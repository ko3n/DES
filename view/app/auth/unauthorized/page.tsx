export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="max-w-md p-8 bg-white rounded shadow">
        <h1 className="text-xl font-semibold">Unauthorized</h1>
        <p className="mt-4 text-sm">
          Only users with a <code>@dlsu.edu.ph</code> email are allowed to sign
          in.
        </p>
        <div className="mt-6">
          <a href="/" className="underline">
            Return to home
          </a>
        </div>
      </div>
    </div>
  );
}
