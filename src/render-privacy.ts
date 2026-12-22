/** Keep this true to the code: every cookie and storage key is listed, and `PRIVACY_UPDATED` changes with the text. */
const PRIVACY_UPDATED = { iso: '2026-12-23', label: '23 December 2026' };

export const privacyPage = `<h1>Privacy</h1>
<div class="prose">
<p>This page shows whether my sites are up. It has no accounts, forms, cookies, ads or analytics, and its database holds nothing about visitors.</p>

<h2>Who runs it</h2>
<p>Sprucetrap. Write to <a href="mailto:sprucetrap16@gmail.com">sprucetrap16@gmail.com</a> about anything on this page.</p>

<h2>What your browser stores</h2>
<table>
<thead><tr><th scope="col">Name</th><th scope="col">Why</th><th scope="col">How long</th></tr></thead>
<tbody><tr><th scope="row"><code>theme</code></th><td>Remembers Light or Dark. Saved in local storage only after you pick one, and never sent to the server.</td><td>Until you pick System or clear this site’s data</td></tr></tbody>
</table>

<h2>What the host receives</h2>
<p>Vercel hosts this page. Like any web host, it receives your IP address, browser details and the address you open. It needs them to deliver the page and protect it from abuse, and it keeps them for as long as its own logs last. <a href="https://vercel.com/legal/privacy-policy">Vercel’s privacy policy</a> covers that. I don’t copy those details anywhere else.</p>

<h2>Your rights</h2>
<p>Under the Philippine Data Privacy Act you can ask to be informed about your data, see it, correct it, object to its use, have it erased and get a copy. You can also complain to the <a href="https://privacy.gov.ph/">National Privacy Commission</a>. I hold no visitor data to delete, so picking System or clearing this site’s data removes everything this page saved.</p>

<p>Last updated <time datetime="${PRIVACY_UPDATED.iso}">${PRIVACY_UPDATED.label}</time>.</p>
</div>`;
