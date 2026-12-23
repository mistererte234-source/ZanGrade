import React from 'react';

export function ZandevFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer
      className={
        compact
          ? 'text-[11px] text-slate-400 text-center py-2'
          : 'w-full border-t border-slate-200/80 bg-white/70 backdrop-blur-sm py-4 px-6 text-center text-xs text-slate-500'
      }
    >
      <span>Crafted with precision by </span>
      <a
        href="https://zandev.id"
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-slate-800 hover:text-slate-950 underline decoration-slate-300 underline-offset-4 transition-colors"
      >
        Zandev
      </a>
    </footer>
  );
}
