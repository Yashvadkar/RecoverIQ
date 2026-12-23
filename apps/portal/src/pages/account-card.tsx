import * as React from "react";
import "./account-card.css";

type AccountCardProps = {
  account: string;
  name: string;
  title: string;
  details: Array<[string, string]>;
};

export function AccountCard({ account, name, title, details }: AccountCardProps) {
  const [flipped, setFlipped] = React.useState(false);

  function tilt(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const node = event.currentTarget;
    const box = node.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    node.style.setProperty("--rx", (0.5 - y) * 15 + "deg");
    node.style.setProperty("--ry", (x - 0.5) * 18 + "deg");
    node.style.setProperty("--light", x * 100 + "%");
  }

  return (
    <div className="riq-wallet">
      <button type="button" className="riq-wallet-target" aria-pressed={flipped}
        onClick={() => setFlipped(value => !value)}
        onPointerMove={tilt}
        onPointerLeave={({ currentTarget }) => {
          for (const key of ["--rx", "--ry", "--light"]) currentTarget.style.removeProperty(key);
        }}>
        <span className="riq-wallet-tilt">
          <span className="riq-wallet-spin">
            <span className="riq-wallet-face" aria-hidden={flipped}>
              <svg className="riq-wallet-waves" aria-hidden="true" viewBox="0 0 400 240" preserveAspectRatio="none">
                {Array.from({ length: 36 }, (_, i) => (
                  <path key={i} d={`M-20 ${130 + i*5} C125 ${-65+i*11} 237 ${400-i*9} 438 ${-100+i*7}`}
                    fill="none" stroke="currentColor" strokeWidth=".85" />
                ))}
              </svg>
              <span className="riq-wallet-row"><b>RecoverIQ</b><span>{title}</span></span>
              <span className="riq-wallet-account">{account}</span>
              <span className="riq-wallet-row"><span>{name}</span><span>View details ↻</span></span>
            </span>
            <span className="riq-wallet-face riq-wallet-back" aria-hidden={!flipped}>
              {details.map(([key, value]) => (
                <span className="riq-wallet-row" key={key}><span>{key}</span><strong>{value}</strong></span>
              ))}
              <span className="riq-wallet-return">Back to account ↻</span>
            </span>
          </span>
        </span>
      </button>
    </div>
  );
}
