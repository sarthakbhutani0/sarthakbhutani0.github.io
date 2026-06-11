import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 px-4 pt-16 text-center">
      <p className="font-mono text-7xl font-bold text-gradient">404</p>
      <h1 className="text-2xl font-semibold">This page wandered off</h1>
      <p className="max-w-md text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link
        href="/"
        className="rounded-xl bg-accent px-6 py-3 font-medium text-white transition-colors hover:bg-accent/90"
      >
        Back to home
      </Link>
    </div>
  );
}
