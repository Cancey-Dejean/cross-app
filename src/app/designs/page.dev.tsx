import Link from "next/link";

const m = (id: string) => `https://mobbin.com/screens/${id}`;

const examples = [
  {
    id: "a",
    name: "A · Reading Room",
    direction: "One quiet column. Search, results and reader are separate full pages, with references hung in the margin like a printed Bible.",
    refs: [
      ["Elicit question entry", m("b409307c-ba80-4106-bd17-d702b165087f")],
      ["Substack single-column results", m("bb39052c-33ec-48e9-add4-c57a0230dd54")],
      ["Amazon book reader", m("374186a9-1431-4480-8386-7c40754f5959")],
    ],
    tradeoff: "Best focus and simplest on phones. Comparing several passages means going back and forth.",
  },
  {
    id: "b",
    name: "B · Study Desk",
    direction: "Results stay on the left while the full chapter opens beside them, highlighted. On small screens the chapter opens in a panel.",
    refs: [
      ["Sana flat result rows", m("770670e1-c355-47c3-b855-87f507721bc8")],
      ["Twenty detail side panel", m("b94dbaba-0437-4bd4-acce-8730e1739249")],
      ["Apple Books inline highlight", m("d6766fdb-6038-4359-99d3-adf6a50ca363")],
    ],
    tradeoff: "Fastest for checking context. Denser, and needs a wide screen to shine.",
  },
  {
    id: "c",
    name: "C · Canon Atlas",
    direction: "A strip of all 66 books shows where matches fall. Passages expand in place into their surrounding chapter.",
    refs: [
      ["Surfshark restrained landing", m("1ab6c44c-6a86-407f-b41d-08b26ad839de")],
      ["Slite reference-and-snippet rows", m("0198e487-5699-486c-8052-9ebe4a153ab4")],
      ["Headway large serif reading", m("695fe217-362c-46f9-97b5-fcd4503e31db")],
    ],
    tradeoff: "Most distinctive and shows spread across Scripture. Canon order replaces relevance order, and the map takes learning.",
  },
];

export default function DesignsIndex() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Search, results and reader: three examples</h1>
        <p className="text-muted-foreground">
          Try “What does the Bible say about eating pork?” in each. The passages are real BSB text, hand-picked from the plan. No search or ranking is running.
        </p>
      </header>
      <p>
        <Link href="/designs/search" className="font-semibold underline underline-offset-4">
          Search screens (P0.4)
        </Link>
        : the chosen design, Study Desk, with every search state.
      </p>
      <p>
        <Link href="/designs/bible/bsb/mark/7" className="font-semibold underline underline-offset-4">Chapter reader (P0.5)</Link>
        {" · "}
        <Link href="/designs/compare/mark/7?verses=14-18&translations=bsb,web" className="font-semibold underline underline-offset-4">Comparison (P0.5)</Link>
        {" · "}
        <Link href="/designs/explore/MRK.7.19" className="font-semibold underline underline-offset-4">Cross-reference graph (P0.6)</Link>
        {" · "}
        <Link href="/designs/admin" className="font-semibold underline underline-offset-4">Embeddings dashboard (P7.4)</Link>
      </p>
      <ul className="flex flex-col divide-y divide-border border-y border-border">
        {examples.map((example) => (
          <li key={example.id} className="flex flex-col gap-2 py-6">
            <h2 className="text-lg font-semibold">
              <Link href={`/designs/${example.id}`} className="underline underline-offset-4">
                {example.name}
              </Link>
            </h2>
            <p>{example.direction}</p>
            <p className="text-sm text-muted-foreground">Tradeoff: {example.tradeoff}</p>
            <p className="text-sm">
              Mobbin basis:{" "}
              {example.refs.map(([label, href], index) => (
                <span key={href}>
                  {index > 0 && " · "}
                  <a href={href} className="underline underline-offset-4">{label}</a>
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
