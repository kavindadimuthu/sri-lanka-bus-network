import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };

const REPO = "https://github.com/kavindadimuthu/sri-lanka-bus-network";

export default function Privacy() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-5 text-sm leading-6">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p className="text-slate-600">Last updated 25 December 2026. Pathfinder LK is a community project. It collects only what it needs to run the site and improve the bus data.</p>

      <h2 className="text-lg font-semibold">If you only browse</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li><b>No account, no cookies.</b> Finding routes and browsing stops works without signing in, and no tracking cookies are set.</li>
        <li><b>Anonymous usage records</b>, to see what people need and where the data is wrong: the two stops of a route search and how many buses were found, stop names typed that matched no stop, which route and stop pages were opened, and when a contribution form was opened. Each record also has the country (from your network) and whether the device is a phone or a computer. We do <b>not</b> store your IP address, browser details, location or any identifier that links records to you or to each other.</li>
        <li><b>Visitor statistics</b> from <a className="underline" href="https://vercel.com/docs/analytics/privacy-policy">Vercel Web Analytics</a>: page views, referring sites, countries and device types, counted without cookies and shown only as totals.</li>
        <li><b>&quot;Nearest stop to me&quot;</b> uses your location only inside your browser to pick the closest stop; it is never sent to us.</li>
        <li><b>Map tiles</b> come from OpenStreetMap&apos;s servers, which see your IP address as for any website (<a className="underline" href="https://osmfoundation.org/wiki/Privacy_Policy">OSM privacy policy</a>).</li>
      </ul>

      <h2 className="text-lg font-semibold">If you create a contributor account</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li><b>Name, email and password.</b> The password is stored only as a secure hash. Your email is seen only by the maintainers.</li>
        <li><b>Your contributions</b> (what you reported, notes, suggested positions and names) are stored with your account. Your <b>name and notes are shown publicly</b> on the stop or route page, and contributions may be exported into the open dataset&apos;s review files (with your name and an account number, not your email).</li>
        <li>A <b>sign-in cookie</b> keeps you logged in for 30 days. It is needed for the site to work and is not used for tracking.</li>
      </ul>

      <h2 className="text-lg font-semibold">Where it is kept, and for how long</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li>The site runs on Vercel and the database on Neon (Singapore region).</li>
        <li>Anonymous usage records are deleted after about 13 months.</li>
        <li>Accounts and contributions are kept until you ask us to delete them. Accepted corrections that went into a dataset release stay in that release.</li>
        <li>We do not sell or share data, and there is no advertising.</li>
      </ul>

      <h2 className="text-lg font-semibold">Your rights</h2>
      <p>Under Sri Lanka&apos;s Personal Data Protection Act No. 9 of 2022 you can ask to see, correct or delete your personal data, or withdraw from contributing. To do so, open an issue on the project&apos;s <a className="underline" href={`${REPO}/issues`}>GitHub page</a> (don&apos;t post your email publicly; say which account name it is about and we will reply).</p>
      <p className="text-slate-500">See also <Link className="underline" href="/about">About &amp; how corrections work</Link>.</p>
    </div>
  );
}
