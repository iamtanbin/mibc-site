// Puts the help bubble on the static website pages. scripts/build-site.mjs bundles
// this file into out/a/chat.js and adds it to every public page.
import { createRoot } from 'react-dom/client';
import { SupportBubble } from './support-bubble';

createRoot(document.body.appendChild(document.createElement('div'))).render(<SupportBubble />);
