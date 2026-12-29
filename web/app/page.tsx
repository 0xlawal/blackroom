import { TopBar } from "@/components/top-bar";
import { Sidebar } from "@/components/sidebar";
import { Intro } from "@/components/intro";
import { ReplayIntro } from "@/components/replay-intro";
import { EpochPanel } from "@/components/epoch-panel";
import { DepositPanel } from "@/components/deposit-panel";
import { OrderForm } from "@/components/order-form";
import { Book } from "@/components/book";
import { MyOrders } from "@/components/my-orders";
import { CrossPanel } from "@/components/cross-panel";
import { EXPLORER_URL, POOL_ADDRESS } from "@/lib/config";

const LOOP = [
  { step: "01", label: "fund the ledger", detail: "encrypted balances" },
  { step: "02", label: "seal an order", detail: "price and size never leave ciphertext" },
  { step: "03", label: "window closes", detail: "time is the only admin" },
  { step: "04", label: "anyone crosses", detail: "midpoint, on ciphertexts" },
  { step: "05", label: "develop your fills", detail: "permit-gated, owner only" },
];

function Statement() {
  return (
    <section
      id="overview"
      className="streak scroll-mt-36 overflow-hidden rounded-xl border border-rule bg-panel px-6 py-9 md:px-9 md:py-12 lg:scroll-mt-28"
    >
      <div className="relative">
        <p className="micro">
          zama fhevm · bnb smart chain testnet · encrypted call auction
        </p>
        <h1 className="mt-5 max-w-[16ch] font-display text-[clamp(2.5rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.01em] text-paper">
          Sealed orders in.{" "}
          <em className="text-safelight italic">One price out.</em>
        </h1>
        <p className="mt-6 max-w-[64ch] leading-relaxed text-fade">
          Blackroom is a dark pool that clears like a call auction. Your limit
          order — side, size, price — stays encrypted through the whole window;
          the book can prove an order exists without reading a digit of it.
          When the window shuts, anyone can cross pairs on ciphertexts, every
          trade settles at one uniform midpoint, and only the two traders ever
          develop the result.
        </p>

        <ol className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {LOOP.map((item) => (
            <li
              key={item.step}
              className="rounded-lg border border-rule bg-ink/70 px-4 py-4"
            >
              <span className="micro text-safelight">{item.step}</span>
              <p className="mt-2 font-accent text-[0.95rem] leading-snug text-paper">
                {item.label}
              </p>
              <p className="mt-1.5 text-sm leading-snug text-fade">
                {item.detail}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function DeployNotice() {
  return (
    <div className="mt-5 rounded-xl border border-danger/50 bg-panel px-5 py-4">
      <p className="micro text-danger">contract not deployed in this build</p>
      <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-fade">
        No <code className="font-mono text-[0.85em] text-paper">NEXT_PUBLIC_POOL_ADDRESS</code>{" "}
        is set, so every panel below is read-only. Deploy with{" "}
        <code className="font-mono text-[0.85em] text-paper">
          forge script script/Deploy.s.sol --rpc-url … --broadcast
        </code>
        , set the env var, and the terminal goes live.
      </p>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-12 border-t border-rule">
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 px-4 py-6 md:px-6">
        <p className="micro max-w-[52ch] leading-relaxed">
          no admin keys · windows open by clock · pairs cross by anyone ·
          fills develop under a trader&apos;s own permit
        </p>
        <nav className="flex flex-wrap gap-x-6 gap-y-2">
          <ReplayIntro />
          {POOL_ADDRESS.length > 0 && (
            <a
              className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
              href={`${EXPLORER_URL}/address/${POOL_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
            >
              contract
            </a>
          )}
          <a
            className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
            href="https://github.com/0xlawal/blackroom"
            target="_blank"
            rel="noreferrer"
          >
            source
          </a>
          <a
            className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
            href="https://docs.zama.org/protocol"
            target="_blank"
            rel="noreferrer"
          >
            zama docs
          </a>
          <a
            className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
            href="https://bnbchain.dev/en/bnb-smart-chain/hackathons/bnb-privacy-hackathon"
            target="_blank"
            rel="noreferrer"
          >
            bnb privacy hackathon
          </a>
        </nav>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <>
      <Intro />
      <Sidebar />

      <div className="relative z-10 flex min-h-screen w-full flex-col lg:pl-64">
        <TopBar />

        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 md:px-6">
          <Statement />
          {POOL_ADDRESS.length === 0 && <DeployNotice />}

          <div className="mt-5 grid gap-5 lg:grid-cols-[26rem_minmax(0,1fr)]">
            {/* the machine: clock, ledger, ticket */}
            <div className="flex flex-col gap-5">
              <EpochPanel />
              <DepositPanel />
              <OrderForm />
            </div>

            {/* the ledger: book, owner view, crossing */}
            <div className="flex flex-col gap-5">
              <Book />
              <div className="grid gap-5 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
                <MyOrders />
                <CrossPanel />
              </div>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}
