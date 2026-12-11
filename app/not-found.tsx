import Image from 'next/image';

export default function NotFound() {
  return <main className="not-found-page">
    <a href="/" aria-label="MIBC home"><Image src="/images/mibc-logo.webp" alt="NSU MIBC" width={112} height={80} /></a>
    <h1>This page couldn’t<br />be <em>found.</em></h1>
    <p>The link may have changed. Head back to the home page to find your way.</p>
    <a className="button" href="/">Back to home</a>
  </main>;
}
