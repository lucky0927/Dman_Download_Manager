import React, { useState } from 'react';
import {
  HelpCircle,
  BookOpen,
  Download,
  ListOrdered,
  Globe,
  Zap,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
  category: string;
}

export const HelpPage: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs: FaqItem[] = [
    {
      category: 'Getting Started',
      question: 'How do I start a download in DownloadHub?',
      answer:
        'Click "New Download" in the left sidebar, paste your direct HTTP/HTTPS link, select an output folder and category, then click "Start Download". DownloadHub will automatically accelerate your transfer using multi-connection streams.',
    },
    {
      category: 'Downloads & Engine',
      question: 'What download engine powers DownloadHub?',
      answer:
        'DownloadHub integrates aria2c, the high-performance multi-protocol utility that segments files and downloads chunks concurrently across multiple sockets.',
    },
    {
      category: 'Queue Management',
      question: 'How does the download queue work?',
      answer:
        'When you select "Add to Queue", tasks are placed in line and processed according to your concurrent tasks limit (configurable in Settings, default: 3 simultaneous tasks).',
    },
    {
      category: 'Scheduler & Tray',
      question: 'Do scheduled downloads run when I close the window?',
      answer:
        'Enable "Minimize to system tray on window close" in Settings → Advanced & Tray so DownloadHub stays active in your tray and executes scheduled tasks on time. Scheduled tasks cannot wake a powered-off PC; missed schedules run on next launch.',
    },
    {
      category: 'Bandwidth & Speed',
      question: 'How do global bandwidth profiles interact with per-download limits?',
      answer:
        'You can switch global presets (Unlimited, High Speed, Normal, Limited) or custom profiles from Settings → Bandwidth & Speed or the bottom Status Bar, and set individual speed caps per download in Library. aria2 always enforces the most restrictive cap.',
    },
    {
      category: 'Torrents',
      question: 'Can I download torrents and magnet links?',
      answer:
        'Yes! The Torrents module supports lawful magnet links and .torrent files for open-source software, distributions, and public domain archives.',
    },
    {
      category: 'Security & Privacy',
      question: 'Is an online account required?',
      answer:
        'No. DownloadHub is strictly local-first. All profile information, preferences, and download history are stored directly on your machine in a local SQLite database. No telemetry or credentials are sent to cloud servers.',
    },
    {
      category: 'Troubleshooting',
      question: 'What should I do if a download fails?',
      answer:
        'Verify your network connection and ensure the server link has not expired. Many file hosts generate time-limited tokens that must be refreshed if paused for too long.',
    },
  ];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
          Help & User Guide
        </h1>
        <p className="text-xs text-text-dark-muted mt-1">
          Complete documentation, troubleshooting steps, and frequently asked questions.
        </p>
      </div>

      {/* Guide Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] space-y-2">
          <Download size={18} className="text-accent-primary" />
          <h3 className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            Multi-Stream Speed
          </h3>
          <p className="text-[11px] text-text-dark-muted leading-relaxed">
            Downloads are split into parallel chunks to maximize bandwidth utilization.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] space-y-2">
          <Globe size={18} className="text-accent-secondary" />
          <h3 className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            Isolated Browser
          </h3>
          <p className="text-[11px] text-text-dark-muted leading-relaxed">
            Browse web pages safely without exposing privileged system APIs or storage.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] space-y-2">
          <ShieldCheck size={18} className="text-accent-primary" />
          <h3 className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            Local SQLite DB
          </h3>
          <p className="text-[11px] text-text-dark-muted leading-relaxed">
            100% offline data storage. Your history and settings never leave your computer.
          </p>
        </div>
      </div>

      {/* FAQ Accordion */}
      <div className="p-6 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] space-y-4">
        <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] flex items-center space-x-2">
          <BookOpen size={16} className="text-accent-primary" />
          <span>Frequently Asked Questions</span>
        </h3>

        <div className="space-y-2">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={faq.question}
                className="rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] overflow-hidden"
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] hover:text-accent-primary transition-colors"
                >
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-background-dark-card border border-background-dark-border text-accent-secondary font-mono">
                      {faq.category}
                    </span>
                    <span>{faq.question}</span>
                  </div>
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {isOpen && (
                  <div className="px-4 pb-3 pt-1 text-xs text-text-dark-muted leading-relaxed border-t border-background-dark-border/40">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
