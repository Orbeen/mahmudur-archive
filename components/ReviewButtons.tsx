// Approve-as-verified / approve-as-partial / reject buttons shared by statements and timeline.
export function ReviewButtons({ id, action, del }: { id: number; action: (f: FormData) => Promise<void>; del: (f: FormData) => Promise<void> }) {
  const b = (decision: string, label: string, cls = '') => (
    <form action={action}><input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value={decision} /><button className={cls}>{label}</button></form>
  );
  return (
    <div className="row">
      {b('verified', 'Approve · Verified')}
      {b('partially_verified', 'Approve · Partial', 'secondary')}
      {b('rejected', 'Reject', 'danger')}
      <form action={del}><input type="hidden" name="id" value={id} /><button className="danger">Delete</button></form>
    </div>
  );
}
