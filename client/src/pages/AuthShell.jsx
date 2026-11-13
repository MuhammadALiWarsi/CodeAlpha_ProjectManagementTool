import Logo from '../components/Logo.jsx';

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-7 text-center">
          <Logo large />
          <h1 className="mt-5 text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-6 shadow-card">{children}</div>
        <div className="mt-4 text-center text-sm text-muted">{footer}</div>
      </div>
    </div>
  );
}
