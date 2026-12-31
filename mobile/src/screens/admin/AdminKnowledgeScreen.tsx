import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import { api } from '../../services/api';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../../components/UiPrimitives';

export const AdminKnowledgeScreen: React.FC = () => {
  const route = useRoute<any>();
  const { tokens } = useTheme();

  const [docs, setDocs] = useState<any[]>([]);
  const [reviewStatus, setReviewStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [collectionType, setCollectionType] = useState('Electropathy Remedies');
  const [contentText, setContentText] = useState('');
  const [uploading, setUploading] = useState(false);

  const [historyTitle, setHistoryTitle] = useState('');
  const [versions, setVersions] = useState<any[] | null>(null);

  const load = useCallback(async (st = reviewStatus, q = search) => {
    setRefreshing(true);
    try {
      const res = await api.adminListDatasets(st, { search: q });
      if (res.success) setDocs(res.documents || []);
    } finally {
      setRefreshing(false);
    }
  }, [reviewStatus, search]);

  useEffect(() => {
    void load();
  }, [reviewStatus]);

  useEffect(() => {
    if (route.params?.openUpload) setUploadOpen(true);
  }, [route.params]);

  const handleUpload = async () => {
    if (!title.trim() || !sourceName.trim() || !contentText.trim()) {
      Alert.alert('Required', 'Title, Author/Source, and reference text are required.');
      return;
    }
    setUploading(true);
    try {
      const res = await api.adminUploadTextDataset({
        title: title.trim(),
        sourceName: sourceName.trim(),
        collectionType,
        evidenceClass: 'Class_II_B',
        documentType: 'clinical_guideline',
        publicationDate: new Date().toISOString().slice(0, 10),
        contentText: contentText.trim(),
      });
      if (res.success) {
        setUploadOpen(false);
        setTitle('');
        setSourceName('');
        setContentText('');
        void load();
        Alert.alert('Uploaded', 'Reference staged as Awaiting Review for Doctor verification.');
      } else {
        Alert.alert('Upload Failed', res.message || 'Could not upload dataset.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleHistory = async (doc: any) => {
    const res = await api.adminGetDatasetVersions(doc.id);
    if (res.success) {
      setHistoryTitle(doc.title || doc.fileName || 'Versions');
      setVersions(res.versions || []);
    }
  };

  const handleArchiveToggle = async (doc: any) => {
    const action = doc.reviewStatus === 'deprecated' ? 'restore' : 'archive';
    const res = await api.adminArchiveDataset(doc.id, action);
    if (res.success) void load();
    else Alert.alert('Error', res.message || 'Action failed.');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title="Medical Knowledge"
          subtitle="Upload & manage clinical references (Doctor-verified before AI use)"
          right={<PrimaryButton label="+ Upload" compact onPress={() => setUploadOpen(true)} />}
        />
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            void load(reviewStatus, t);
          }}
          placeholder="Search title or source..."
          placeholderTextColor={tokens.textLight}
          style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
        />
        <ChipRow
          items={[
            { id: 'all', label: 'All' },
            { id: 'pending_review', label: 'Awaiting Review' },
            { id: 'verified', label: 'Approved' },
            { id: 'rejected', label: 'Rejected' },
            { id: 'deprecated', label: 'Archived' },
          ]}
          selectedId={reviewStatus}
          onSelect={setReviewStatus}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {docs.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>No reference documents in this view.</Text></Card>
        ) : (
          docs.map((doc) => {
            const st = doc.reviewStatus;
            const tone = st === 'verified' ? 'success' : st === 'pending_review' ? 'warning' : st === 'rejected' ? 'danger' : 'neutral';
            const stLabel = st === 'verified' ? 'Approved' : st === 'pending_review' ? 'Awaiting Review' : st === 'deprecated' ? 'Archived' : st;
            return (
              <Card key={doc.id} style={{ gap: 8 }}>
                <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 14.5 }}>
                  {doc.title || doc.fileName || 'Reference Document'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Badge label={stLabel} tone={tone} />
                  {doc.collectionType ? <Badge label={doc.collectionType} tone="primary" /> : null}
                </View>
                <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
                  Source: {doc.sourceName || 'Clinical Team'} • v{doc.version || 1} • {new Date(doc.createdAt).toLocaleDateString()}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PrimaryButton label="History" variant="outline" compact onPress={() => void handleHistory(doc)} />
                  <PrimaryButton
                    label={st === 'deprecated' ? 'Restore' : 'Archive'}
                    variant="outline"
                    compact
                    onPress={() => void handleArchiveToggle(doc)}
                  />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <SheetModal visible={uploadOpen} title="Upload Medical Reference" onClose={() => setUploadOpen(false)}>
        <FormField label="Reference Title *" value={title} onChangeText={setTitle} placeholder="e.g. Pediatric S1 Dilution Guide" />
        <FormField label="Author / Source *" value={sourceName} onChangeText={setSourceName} placeholder="e.g. Clinical Guideline v2" />
        <ChipRow
          items={[
            { id: 'Electropathy Remedies', label: 'Remedies' },
            { id: 'Clinical Guidelines', label: 'Guidelines' },
            { id: 'Contraindications', label: 'Contraindications' },
            { id: 'Diseases & Conditions', label: 'Diseases' },
          ]}
          selectedId={collectionType}
          onSelect={setCollectionType}
        />
        <FormField
          label="Reference Content *"
          value={contentText}
          onChangeText={setContentText}
          multiline
          placeholder="Paste clinical guideline or monograph text..."
        />
        <PrimaryButton label="Stage Reference for Review" loading={uploading} onPress={() => void handleUpload()} />
      </SheetModal>

      <SheetModal visible={versions !== null} title={`History: ${historyTitle}`} onClose={() => setVersions(null)}>
        {(versions || []).map((v) => (
          <Card key={v.id} style={{ padding: 10, gap: 3 }}>
            <Text style={{ color: tokens.textMain, fontWeight: '700' }}>Version {v.version} — {v.reviewStatus}</Text>
            <Text style={{ color: tokens.textMuted, fontSize: 12 }}>{new Date(v.createdAt).toLocaleString()}</Text>
          </Card>
        ))}
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  container: { padding: 14, gap: 10, paddingBottom: 32 },
});
