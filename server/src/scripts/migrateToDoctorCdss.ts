import dotenv from 'dotenv';
import { prisma } from '../db/prisma.js';
import { normalizePhoneNumber } from '../utils/phone.js';

dotenv.config();

async function generateNextPatientCode(year: number, seq: number): Promise<string> {
  return `PAT-${year}-${String(seq).padStart(4, '0')}`;
}

export async function runDoctorCdssMigration() {
  const currentYear = new Date().getFullYear();

  console.log('\n======================================================');
  console.log('🔄 ELECTROPATHY AI: NON-DESTRUCTIVE DOCTOR-CDSS MIGRATION');
  console.log('======================================================\n');

  const preStats = {
    users: await prisma.user.count(),
    patientCases: await prisma.patientCase.count(),
    patientProfiles: await prisma.patientProfile.count(),
    conversations: await prisma.conversation.count(),
    messages: await prisma.message.count(),
  };
  console.log('[PRE-MIGRATION COUNTS]', preStats);

  const summary = await prisma.$transaction(async (tx: any) => {
    // 1. Normalize legacy 'practitioner' role to 'doctor'
    const normalizedDoctors = await tx.user.updateMany({
      where: { role: 'practitioner' },
      data: { role: 'doctor', accountStatus: 'active' }
    });

    // 2. Ensure Doctor rows exist for all 'doctor' users and clinical admins
    const clinicalUsers = await tx.user.findMany({
      where: {
        OR: [
          { role: 'doctor' },
          { role: 'admin', userType: 'practitioner' }
        ]
      }
    });

    let createdDoctors = 0;
    let primaryDoctorId: string | null = null;

    for (const u of clinicalUsers) {
      let doc = await tx.doctor.findUnique({ where: { userId: u.id } });
      if (!doc) {
        doc = await tx.doctor.create({
          data: {
            userId: u.id,
            verificationStatus: 'verified',
            verifiedAt: new Date(),
            specialization: 'Electropathy & Clinical Practice',
          }
        });
        createdDoctors++;
      }
      if (!primaryDoctorId || u.role === 'doctor') {
        primaryDoctorId = doc.id;
      }
    }

    // Track current highest patientCode sequence for this year
    const existingPatientsCount = await tx.patient.count();
    let seqCounter = existingPatientsCount + 1;

    // 3. Migrate PatientProfile rows into standalone Patient records
    const profiles = await tx.patientProfile.findMany();
    let migratedProfiles = 0;

    for (const profile of profiles) {
      const existingPatient = await tx.patient.findUnique({
        where: { legacyProfileId: profile.id }
      });

      let patientRecord = existingPatient;
      if (!patientRecord) {
        const patientCode = await generateNextPatientCode(currentYear, seqCounter++);
        patientRecord = await tx.patient.create({
          data: {
            patientCode,
            fullName: profile.fullName || 'Unnamed Patient',
            dateOfBirth: profile.dateOfBirth,
            age: profile.age,
            gender: profile.gender,
            phone: profile.phone,
            email: profile.email,
            city: profile.location,
            consentStatus: profile.consentStatus || 'consented',
            registeredByDoctorId: primaryDoctorId,
            legacyProfileId: profile.id
          }
        });
        migratedProfiles++;

        if (profile.consentStatus === 'consented') {
          await tx.consentRecord.create({
            data: {
              patientId: patientRecord.id,
              consentType: 'clinical_treatment',
              granted: true,
              recordedByDoctorId: primaryDoctorId,
              notes: 'Migrated from legacy PatientProfile consent record'
            }
          });
        }
      }

      if (primaryDoctorId) {
        await tx.doctorPatientAccess.upsert({
          where: {
            doctorId_patientId: {
              doctorId: primaryDoctorId,
              patientId: patientRecord.id
            }
          },
          create: {
            doctorId: primaryDoctorId,
            patientId: patientRecord.id,
            accessLevel: 'owner'
          },
          update: {
            revokedAt: null
          }
        });
      }

      // Relink legacy conversations belonging to the profile's userId
      if (profile.userId) {
        await tx.conversation.updateMany({
          where: {
            userId: profile.userId,
            patientId: null
          },
          data: {
            patientId: patientRecord.id,
            origin: 'legacy_patient_archive'
          }
        });
      }
    }

    // 4. Migrate PatientCase rows not yet linked to a Patient
    const unlinkedCases = await tx.patientCase.findMany({
      where: { patientId: null }
    });
    let linkedCases = 0;

    for (const c of unlinkedCases) {
      const norm = normalizePhoneNumber(c.contactNumber || '');
      const normalizedPhone = norm.isValid ? norm.e164 : c.contactNumber;

      // Try to find existing standalone Patient by phone + name
      let targetPatient = await tx.patient.findFirst({
        where: {
          AND: [
            { fullName: { equals: c.patientName, mode: 'insensitive' } },
            normalizedPhone ? { phone: normalizedPhone } : {}
          ]
        }
      });

      if (!targetPatient) {
        const patientCode = await generateNextPatientCode(currentYear, seqCounter++);
        // Find treating doctor if practitionerId maps to a Doctor
        const caseDoctor = await tx.doctor.findUnique({ where: { userId: c.practitionerId } });
        const ownerDoctorId = caseDoctor?.id || primaryDoctorId;

        targetPatient = await tx.patient.create({
          data: {
            patientCode,
            fullName: c.patientName,
            age: c.age,
            gender: c.gender,
            phone: normalizedPhone || null,
            city: c.city || null,
            occupation: c.occupation || null,
            consentStatus: 'consented',
            registeredByDoctorId: ownerDoctorId
          }
        });

        if (ownerDoctorId) {
          await tx.doctorPatientAccess.upsert({
            where: {
              doctorId_patientId: {
                doctorId: ownerDoctorId,
                patientId: targetPatient.id
              }
            },
            create: {
              doctorId: ownerDoctorId,
              patientId: targetPatient.id,
              accessLevel: 'owner'
            },
            update: { revokedAt: null }
          });
        }
      }

      await tx.patientCase.update({
        where: { id: c.id },
        data: { patientId: targetPatient.id }
      });
      linkedCases++;
    }

    // 5. Mark remaining legacy patient/student conversations as legacy_patient_archive
    const legacyUsers = await tx.user.findMany({
      where: {
        role: { in: ['patient', 'student', 'researcher'] }
      },
      select: { id: true }
    });
    const legacyUserIds = legacyUsers.map((u: { id: string }) => u.id);

    let archivedConversations = 0;
    let revokedTokens = 0;
    let decommissionedUsers = 0;

    if (legacyUserIds.length > 0) {
      const convRes = await tx.conversation.updateMany({
        where: { userId: { in: legacyUserIds } },
        data: { origin: 'legacy_patient_archive' }
      });
      archivedConversations = convRes.count;

      const tokenRes = await tx.refreshToken.updateMany({
        where: { userId: { in: legacyUserIds }, isRevoked: false },
        data: { isRevoked: true }
      });
      revokedTokens = tokenRes.count;

      const userRes = await tx.user.updateMany({
        where: { id: { in: legacyUserIds } },
        data: {
          isActive: false,
          accountStatus: 'decommissioned_patient_account'
        }
      });
      decommissionedUsers = userRes.count;
    }

    return {
      normalizedDoctors: normalizedDoctors.count,
      createdDoctors,
      migratedProfiles,
      linkedCases,
      archivedConversations,
      revokedTokens,
      decommissionedUsers
    };
  });

  // Post-migration verification
  const postStats = {
    users: await prisma.user.count(),
    doctors: await prisma.doctor.count(),
    patients: await prisma.patient.count(),
    doctorPatientAccess: await prisma.doctorPatientAccess.count(),
    patientCases: await prisma.patientCase.count(),
    orphanedCases: await prisma.patientCase.count({ where: { patientId: null } }),
    conversations: await prisma.conversation.count(),
    messages: await prisma.message.count(),
  };

  console.log('[MIGRATION SUMMARY]', summary);
  console.log('[POST-MIGRATION COUNTS]', postStats);

  if (postStats.users !== preStats.users || postStats.patientCases !== preStats.patientCases || postStats.messages !== preStats.messages) {
    throw new Error('Data parity verification failed: row counts changed unexpectedly!');
  }
  if (postStats.orphanedCases > 0) {
    throw new Error(`Integrity check failed: ${postStats.orphanedCases} patient_cases remain unlinked!`);
  }

  console.log('✔ Migration & integrity verification passed with zero data loss.\n');
}

const isDirectExecution = process.argv[1]?.includes('migrateToDoctorCdss');
if (isDirectExecution) {
  runDoctorCdssMigration()
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
