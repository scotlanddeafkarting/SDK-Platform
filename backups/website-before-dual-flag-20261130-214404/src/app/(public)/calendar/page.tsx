import { permanentRedirect } from 'next/navigation';

/** Old address — forwards to the new page. */
export default function Redirect() {
  permanentRedirect('/events');
}
