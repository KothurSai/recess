import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="font-hand text-4xl text-ink-2">This page was torn out of the notebook.</p>
      <h1 className="mt-2 font-display text-7xl font-extrabold">404</h1>
      <Link to="/" className="mt-8 inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-paper">Back to the playground</Link>
    </div>
  );
}
