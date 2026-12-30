const TELEGRAM_SUPPORT_URL = "https://t.me/investorlogs1";

export function TelegramSupportButton() {
  return (
    <a
      href={TELEGRAM_SUPPORT_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Need help? Chat with Support on Telegram"
      className="group fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-4 focus-visible:ring-offset-zinc-950"
    >
      <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 shadow-lg shadow-black/30 transition sm:pointer-events-none sm:translate-y-1 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:group-focus-visible:translate-y-0 sm:group-focus-visible:opacity-100">
        Need help? Chat with Support
      </span>
      <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-zinc-900 shadow-lg shadow-black/40 transition duration-200 group-hover:border-emerald-300 group-hover:shadow-[0_0_24px_rgba(52,211,153,0.28)] group-focus-visible:border-emerald-300">
        <svg
          aria-hidden="true"
          viewBox="0 0 48 48"
          className="h-9 w-9"
          fill="none"
        >
          <circle cx="24" cy="17" r="8" fill="#a7f3d0" />
          <path
            d="M8 41c1.7-8 7.7-12 16-12s14.3 4 16 12"
            fill="#34d399"
            stroke="#a7f3d0"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <path
            d="M19 18c1.1 1.4 2.8 2.2 5 2.2s3.9-.8 5-2.2"
            stroke="#047857"
            strokeLinecap="round"
            strokeWidth="1.5"
          />
        </svg>
        <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-zinc-900 bg-emerald-400">
          <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50 motion-reduce:animate-none" />
          <span className="relative h-full w-full rounded-full bg-emerald-400" />
        </span>
      </span>
    </a>
  );
}