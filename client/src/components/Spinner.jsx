import { LoaderCircle } from 'lucide-react';

export default function Spinner({ fullScreen = false }) {
  return (
    <div className={`flex items-center justify-center ${fullScreen ? 'h-full' : 'py-16'}`} role="status" aria-label="Loading">
      <LoaderCircle className="size-6 animate-spin text-muted" />
    </div>
  );
}
