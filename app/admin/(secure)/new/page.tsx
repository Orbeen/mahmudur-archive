import { RecordForm } from '@/components/RecordForm';
import { requireUser, can } from '@/lib/auth';
import { allTopics } from '@/lib/recordInit';

export default async function NewRecord() {
  const user = await requireUser();
  return (<><h1>Add record</h1><RecordForm canReview={can(user, 'editor')} topics={await allTopics()} /></>);
}
