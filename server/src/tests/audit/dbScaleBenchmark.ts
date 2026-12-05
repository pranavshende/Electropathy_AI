import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { pgPool, prisma } from '../../db/prisma.js';

interface TierResult {
  tierLabel: string;
  insertedDoctors: number;
  insertedPatients: number;
  insertedConsultations: number;
  patientListExecutionMs: number;
  patientListPlan: string;
  patientProfileJoinMs: number;
  auditLogQueryMs: number;
  vectorSearchMs: number;
  ftsSearchMs: number;
  tableSizeBytes: number;
}

function extractExecMs(planRows: Array<{ 'QUERY PLAN': string }>): { execMs: number; planText: string } {
  const planText = planRows.map((r) => r['QUERY PLAN']).join('\n');
  const m = planText.match(/Execution Time:\s*([\d.]+)\s*ms/i);
  return { execMs: m ? parseFloat(m[1]!) : -1, planText };
}

async function runDbScaleBenchmark() {
  console.log('\n======================================================');
  console.log('🗄️   PHASE 7 DATABASE SCALE & EXPLAIN ANALYZE BENCHMARK');
  console.log('======================================================\n');

  const tag = `auditscale_${Date.now()}`;
  const doctorIds: string[] = [];
  const userIds: string[] = [];
  const patientIds: string[] = [];
  const tiers: TierResult[] = [];

  try {
    const dbSizeBefore = await pgPool.query(`SELECT pg_database_size(current_database())::bigint AS bytes`);
    const sampleVecRes = await pgPool.query(
      `SELECT embedding::text AS vec FROM knowledge_chunks WHERE embedding IS NOT NULL LIMIT 1`
    );
    const vecLiteral = sampleVecRes.rows[0]?.vec;

    const scaleSteps = [
      { label: 'Tier-1 (10 Doctors / 500 Patients)', targetDocs: 10, targetPats: 500 },
      { label: 'Tier-2 (25 Doctors / 2,000 Patients)', targetDocs: 25, targetPats: 2000 },
      { label: 'Tier-3 (50 Doctors / 5,000 Patients)', targetDocs: 50, targetPats: 5000 },
    ];

    for (const step of scaleSteps) {
      const docsNeeded = step.targetDocs - doctorIds.length;
      if (docsNeeded > 0) {
        const newUIds: string[] = [];
        const newDIds: string[] = [];
        for (let i = 0; i < docsNeeded; i++) {
          const idx = doctorIds.length + i;
          const uid = `u_${tag}_${idx}`;
          const did = `d_${tag}_${idx}`;
          newUIds.push(uid);
          newDIds.push(did);
        }
        await pgPool.query(
          `INSERT INTO users (id, "mobileNumber", email, "fullName", role, "accountStatus", "isActive", "updatedAt")
           SELECT u_id, '+9199' || lpad((abs(hashtext(u_id)) % 100000000)::text, 8, '0'), u_id || '@test.local', 'Scale Doc', 'doctor', 'active', true, NOW()
           FROM unnest($1::text[]) AS u_id`,
          [newUIds]
        );
        await pgPool.query(
          `INSERT INTO doctors (id, "userId", "verificationStatus", "updatedAt")
           SELECT d_id, u_id, 'verified', NOW()
           FROM unnest($1::text[], $2::text[]) AS t(d_id, u_id)`,
          [newDIds, newUIds]
        );
        userIds.push(...newUIds);
        doctorIds.push(...newDIds);
      }

      const patsNeeded = step.targetPats - patientIds.length;
      if (patsNeeded > 0) {
        const chunk = 1000;
        for (let offset = 0; offset < patsNeeded; offset += chunk) {
          const batchSize = Math.min(chunk, patsNeeded - offset);
          const pIds: string[] = [];
          const pCodes: string[] = [];
          const dRefs: string[] = [];
          const cIds: string[] = [];
          for (let j = 0; j < batchSize; j++) {
            const idx = patientIds.length + j;
            pIds.push(`p_${tag}_${idx}`);
            pCodes.push(`SCALE-${tag.slice(-6)}-${String(idx).padStart(5, '0')}`);
            dRefs.push(doctorIds[idx % doctorIds.length]!);
            cIds.push(`c_${tag}_${idx}`);
          }
          await pgPool.query(
            `INSERT INTO patients (id, "patientCode", "fullName", age, gender, city, "registeredByDoctorId", "consentStatus", "updatedAt")
             SELECT p_id, p_code, 'Scale Patient ' || p_code, 42, 'male', 'Pune', d_id, 'consented', NOW()
             FROM unnest($1::text[], $2::text[], $3::text[]) AS t(p_id, p_code, d_id)`,
            [pIds, pCodes, dRefs]
          );
          await pgPool.query(
            `INSERT INTO doctor_patient_access (id, "doctorId", "patientId", "accessLevel")
             SELECT 'dpa_' || p_id, d_id, p_id, 'owner'
             FROM unnest($1::text[], $2::text[]) AS t(p_id, d_id)`,
            [pIds, dRefs]
          );
          await pgPool.query(
            `INSERT INTO consultations (id, "patientId", "doctorId", status, "chiefComplaint", "updatedAt")
             SELECT c_id, p_id, d_id, 'active', 'Chronic cough and mild fever', NOW()
             FROM unnest($1::text[], $2::text[], $3::text[]) AS t(c_id, p_id, d_id)`,
            [cIds, pIds, dRefs]
          );
          patientIds.push(...pIds);
        }
      }

      await pgPool.query('ANALYZE patients; ANALYZE doctor_patient_access; ANALYZE consultations;');

      const probeDoc = doctorIds[0]!;
      const probePat = patientIds[0]!;

      const listPlan = await pgPool.query(
        `EXPLAIN ANALYZE
         SELECT p.id, p."patientCode", p."fullName", p."updatedAt"
         FROM patients p
         WHERE EXISTS (
             SELECT 1 FROM doctor_patient_access dpa
             WHERE dpa."patientId" = p.id AND dpa."doctorId" = $1 AND dpa."revokedAt" IS NULL
           )
         ORDER BY p."updatedAt" DESC
         LIMIT 15`,
        [probeDoc]
      );
      const listRes = extractExecMs(listPlan.rows);

      const joinPlan = await pgPool.query(
        `EXPLAIN ANALYZE
         SELECT p.id, p."patientCode", p."fullName",
                (SELECT count(*) FROM consultations c WHERE c."patientId" = p.id) AS visit_count
         FROM patients p
         WHERE p.id = $1`,
        [probePat]
      );
      const joinRes = extractExecMs(joinPlan.rows);

      const auditPlan = await pgPool.query(
        `EXPLAIN ANALYZE
         SELECT id, action, "createdAt" FROM audit_logs
         WHERE "adminId" = $1
         ORDER BY "createdAt" DESC
         LIMIT 25`,
        [userIds[0]!]
      );
      const auditRes = extractExecMs(auditPlan.rows);

      let vecMs = -1;
      if (vecLiteral) {
        const vPlan = await pgPool.query(
          `EXPLAIN ANALYZE
           SELECT id, 1 - (embedding <=> $1::vector) AS sim
           FROM knowledge_chunks
           WHERE "isEnabled" = true AND "isApproved" = true AND "reviewStatus" = 'verified' AND embedding IS NOT NULL
           ORDER BY embedding <=> $1::vector ASC
           LIMIT 10`,
          [vecLiteral]
        );
        vecMs = extractExecMs(vPlan.rows).execMs;
      }

      const ftsPlan = await pgPool.query(
        `EXPLAIN ANALYZE
         SELECT id, ts_rank_cd(to_tsvector('english', content), to_tsquery('english', 'fever | headache | scrofoloso')) AS r
         FROM knowledge_chunks
         WHERE "isEnabled" = true AND "isApproved" = true AND "reviewStatus" = 'verified'
           AND to_tsvector('english', content) @@ to_tsquery('english', 'fever | headache | scrofoloso')
         ORDER BY r DESC
         LIMIT 10`
      );
      const ftsMs = extractExecMs(ftsPlan.rows).execMs;

      const sizeRes = await pgPool.query(
        `SELECT (pg_total_relation_size('patients') + pg_total_relation_size('doctor_patient_access') + pg_total_relation_size('consultations'))::bigint AS bytes`
      );

      tiers.push({
        tierLabel: step.label,
        insertedDoctors: doctorIds.length,
        insertedPatients: patientIds.length,
        insertedConsultations: patientIds.length,
        patientListExecutionMs: listRes.execMs,
        patientListPlan: listRes.planText,
        patientProfileJoinMs: joinRes.execMs,
        auditLogQueryMs: auditRes.execMs,
        vectorSearchMs: vecMs,
        ftsSearchMs: ftsMs,
        tableSizeBytes: Number(sizeRes.rows[0]?.bytes || 0),
      });

      console.log(
        `  ✔ ${step.label}: list=${listRes.execMs}ms | profileJoin=${joinRes.execMs}ms | vector=${vecMs}ms | fts=${ftsMs}ms | relBytes=${Math.round(Number(sizeRes.rows[0]?.bytes || 0) / 1024)} KB`
      );
    }

    const dbSizeDuring = await pgPool.query(`SELECT pg_database_size(current_database())::bigint AS bytes`);

    const report = {
      timestamp: new Date().toISOString(),
      databaseSizeBeforeBytes: Number(dbSizeBefore.rows[0]?.bytes || 0),
      databaseSizeAt5000PatientsBytes: Number(dbSizeDuring.rows[0]?.bytes || 0),
      tiers,
    };

    const outPath = path.resolve(process.cwd(), '../docs/testing/raw_db_scale_benchmark.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\n📄 Saved DB scale benchmark to ${outPath}`);
  } finally {
    console.log('\nCleaning up synthetic scale benchmark rows...');
    await pgPool.query(`DELETE FROM consultations WHERE id LIKE $1`, [`c_${tag}_%`]);
    await pgPool.query(`DELETE FROM doctor_patient_access WHERE "patientId" LIKE $1`, [`p_${tag}_%`]);
    await pgPool.query(`DELETE FROM patients WHERE id LIKE $1`, [`p_${tag}_%`]);
    await pgPool.query(`DELETE FROM doctors WHERE id LIKE $1`, [`d_${tag}_%`]);
    await pgPool.query(`DELETE FROM users WHERE id LIKE $1`, [`u_${tag}_%`]);
    await pgPool.query('ANALYZE patients; ANALYZE doctor_patient_access; ANALYZE consultations;');
    await prisma.$disconnect();
    await pgPool.end();
    console.log('Cleanup complete.');
  }
}

runDbScaleBenchmark().catch((err) => {
  console.error('DB Scale Benchmark Fatal Error:', err);
  process.exit(1);
});
