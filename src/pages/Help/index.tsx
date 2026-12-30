import React, { useState } from 'react';
import {
  HelpCircle,
  BookOpen,
  Download,
  Globe,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';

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
      <PageHeader
        title="Help & User Guide"
        description="Complete documentation, troubleshooting steps, and frequently asked questions."
        icon={<HelpCircle size={20} />}
      />

      {/* Guide Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Card className="p-4 space-y-2">
          <Download size={18} className="text-accent-primary" />
          <h3 className="text-xs font-bold text-content-primary">Multi-Stream Speed</h3>
          <p className="text-[11px] text-content-muted leading-relaxed">
            Downloads are split into parallel chunks to maximize bandwidth utilization.
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <Globe size={18} className="text-accent-secondary" />
          <h3 className="text-xs font-bold text-content-primary">Isolated Browser</h3>
          <p className="text-[11px] text-content-muted leading-relaxed">
            Browse web pages safely without exposing privileged system APIs or storage.
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <ShieldCheck size={18} className="text-accent-primary" />
          <h3 className="text-xs font-bold text-content-primary">Local SQLite DB</h3>
          <p className="text-[11px] text-content-muted leading-relaxed">
            100% offline data storage. Your history and settings never leave your computer.
          </p>
        </Card>
      </div>

      {/* FAQ Accordion */}
      <Card className="p-6 space-y-4">
        <h3 className="text-sm font-bold text-content-primary flex items-center space-x-2">
          <BookOpen size={16} className="text-accent-primary" />
          <span>Frequently Asked Questions</span>
        </h3>

        <div className="space-y-2">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={faq.question}
                className="rounded-xl bg-surface-secondary border border-surface-border overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-semibold text-content-primary hover:text-accent-primary transition-colors dh-focus-ring"
                >
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-card border border-surface-border text-accent-secondary font-mono">
                      {faq.category}
                    </span>
                    <span>{faq.question}</span>
                  </div>
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {isOpen && (
                  <div className="px-4 pb-3 pt-2 text-xs text-content-muted leading-relaxed border-t border-surface-border/60">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
};
