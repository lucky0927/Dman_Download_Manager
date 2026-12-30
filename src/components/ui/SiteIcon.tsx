import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

// HTTP favicons cannot be loaded by the privileged renderer's CSP. Keep the
// browser page in its isolated view and show a local icon for these addresses.
export function SiteIcon({ source }: { source: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [source]);
  const allowed = source?.startsWith('https://') || source?.startsWith('data:image/');
  return source && allowed && !failed ? (
    <img src={source} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0 object-contain" onError={() => setFailed(true)} />
  ) : <Globe className="w-3.5 h-3.5 text-accent-primary shrink-0" aria-hidden="true" />;
}
