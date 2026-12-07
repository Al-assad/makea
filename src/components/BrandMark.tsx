const brandMark = new URL('../assets/makea-mark.svg', import.meta.url).href;

export function BrandMark({ className }: { className?: string }) {
  return <img src={brandMark} className={className} alt="" width="32" height="32" />;
}
