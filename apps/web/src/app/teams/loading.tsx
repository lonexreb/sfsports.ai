import { Top } from '@/components/top';
export default function Loading() {
  return <><Top signedIn /><main className="page" aria-busy="true"><p className="muted" role="status">Opening</p><div className="wait" /><div className="wait" /></main></>;
}
