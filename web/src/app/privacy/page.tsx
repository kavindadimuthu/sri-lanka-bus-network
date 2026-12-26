import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageBanner } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy" };

const REPO = "https://github.com/kavindadimuthu/sri-lanka-bus-network";

export default function Privacy() {
  return (
    <Container className="py-6 space-y-4">
      <PageBanner title="Privacy" subtitle="What Pathfinder LK records, why, and for how long. Last updated 26 December 2026." />
      <article className="card max-w-4xl p-6 sm:p-8 space-y-4 text-[0.9375rem] leading-7 text-muted [&_h2]:text-[1.25rem] [&_h2]:font-bold [&_h2]:tracking-[-0.03em] [&_h2]:text-ink [&_h2]:pt-3 [&_h2]:border-t [&_h2]:border-line [&_h2:first-of-type]:border-0 [&_h2:first-of-type]:pt-0 [&_b]:text-ink [&_a]:font-semibold [&_a]:text-blue">
      <p>Pathfinder LK is a community project. It collects only what it needs to run the site and improve the bus data.</p>

      <h2 className="text-lg font-semibold">If you only browse</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li><b>No account, no cookies.</b> Finding routes and browsing stops works without signing in, and no tracking cookies are set.</li>
        <li><b>What we record about a visit</b>, to see what people need, how they use the site and where the data is wrong:
          <ul className="list-[circle] pl-6 mt-1 space-y-1">
            <li>the pages you open (address only) and what you do: route searches (the two stops and how many buses were found), stop names that matched no stop, contribution forms opened and sent;</li>
            <li>the time of each step;</li>
            <li>where the visit came from: the referring website&apos;s name (e.g. google.com, facebook.com) or campaign tags in the link (<code>utm_…</code>), not the full referring address;</li>
            <li>approximate place: country, province/region and city, worked out by our host from your network;</li>
            <li>device type (phone, tablet, computer), operating system and browser name, not the full browser details.</li>
          </ul>
        </li>
        <li><b>How visits are grouped.</b> Steps of one visit are linked by a random visit code kept in your browser&apos;s session storage; it is deleted when you close the tab and is not a cookie. To count unique visitors per day, the server makes a one-way code from your IP address, browser name, today&apos;s date and a secret key. The code changes every day, so visits on different days cannot be linked, and your <b>IP address itself is never stored</b>.</li>
        <li>If you are logged in as an <b>admin</b>, your visits are not recorded.</li>
        <li><b>Visitor statistics</b> from <a href="https://vercel.com/docs/analytics/privacy-policy">Vercel Web Analytics</a>: page views, referring sites, countries and device types, counted without cookies and shown only as totals.</li>
        <li><b>&quot;Nearest stop to me&quot;</b> uses your location only inside your browser to pick the closest stop; it is never sent to us.</li>
        <li><b>Map tiles</b> come from OpenStreetMap&apos;s servers, which see your IP address as for any website (<a href="https://osmfoundation.org/wiki/Privacy_Policy">OSM privacy policy</a>).</li>
      </ul>

      <h2 className="text-lg font-semibold">If you create a contributor account</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li><b>Name, email and password.</b> The password is stored only as a secure hash. Your email is seen only by the maintainers.</li>
        <li><b>Your contributions</b> (what you reported, notes, suggested positions and names) are stored with your account. Your <b>name and notes are shown publicly</b> on the stop or route page, and contributions may be exported into the open dataset&apos;s review files (with your name and an account number, not your email).</li>
        <li>A <b>sign-in cookie</b> keeps you logged in for 30 days. It is needed for the site to work and is not used for tracking.</li>
        <li><b>Comments</b> you post in a stop or route discussion are public with your name. You can delete them at any time; moderators can hide or delete comments that break the rules. Reports you make about a comment are seen only by moderators.</li>
        <li><b>Community wall, leaderboard and your public page</b> show your name, points, badges and accepted contributions (never your email). Turn off &ldquo;Show me in the community&rdquo; on your profile to leave them.</li>
        <li><b>What the maintainers (admins) see:</b> your name, email, when you joined and were last active, your reports and comments. They can mute or suspend accounts that break the guidelines, and every such action is logged.</li>
        <li><b>Profile photo (optional).</b> If you upload one, it is shrunk to 256×256 in your browser and stored with your account. It is shown wherever your name appears in the community, only while &ldquo;Show me in the community&rdquo; is on. Remove it any time from your profile; moderators can remove photos that break the guidelines.</li>
        <li><b>Contributor of the month, release credits and contributor cards</b> use the same public details. Hidden profiles are never featured, named in credits or shown on a card to anyone but you.</li>
        <li><b>Notifications</b> (the bell) tell you when your reports are decided or someone replies to you. They stay inside the site; no emails are sent.</li>
      </ul>

      <h2 className="text-lg font-semibold">Where it is kept, and for how long</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li>The site runs on Vercel and the database on Neon (Singapore region).</li>
        <li>Visit details (visit and visitor codes, city/region, referring site, page addresses) are removed after 90 days; the remaining anonymous counts (e.g. which trips are searched) are deleted after about 13 months.</li>
        <li>Accounts and contributions are kept until you ask us to delete them. Accepted corrections that went into a dataset release stay in that release.</li>
        <li>We do not sell or share data, and there is no advertising.</li>
      </ul>

      <h2 className="text-lg font-semibold">Your rights</h2>
      <p>Under Sri Lanka&apos;s Personal Data Protection Act No. 9 of 2022 you can ask to see, correct or delete your personal data, or withdraw from contributing. To do so, open an issue on the project&apos;s <a href={`${REPO}/issues`}>GitHub page</a> (don&apos;t post your email publicly; say which account name it is about and we will reply).</p>
      <p className="text-slate-500">See also <Link href="/about">About &amp; how corrections work</Link>.</p>
      </article>
    </Container>
  );
}
