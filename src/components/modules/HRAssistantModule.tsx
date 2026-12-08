import React, { useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { Bot, Send, Sparkles, User, RefreshCw, ShieldCheck } from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export const HRAssistantModule: React.FC = () => {
  const { setActiveModule } = useHRMS();
  const { can, effectiveRole } = useRbac();

  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-1',
      sender: 'assistant',
      text: 'Namaste! I am the ZKC HR Copilot. I can assist you with company leave rules, Indian statutory compliance (PF, ESI, TDS, Gratuity), electrical lab safety protocols, and employee lookups. How can I help you today?',
      timestamp: '10:00 AM',
    },
  ]);

  const quickPrompts = [
    'What is the annual Casual & Sick Leave quota?',
    'How is statutory Gratuity computed upon exit?',
    'Tool Gate Pass rules for outside client site testing',
    'PF & UAN employee contribution percentage',
    'POSH grievance reporting and ICC committee steps',
  ];

  if (!can('ai_assistant', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/ai-assistant"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleSend = async (queryToSend?: string) => {
    const q = (queryToSend || inputQuery).trim();
    if (!q) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });

      if (!response.ok) throw new Error('Server request failed');
      const data = await response.json();

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: data.answer || 'I could not retrieve an answer for that query. Please contact HR.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      // Client-side intelligent fallback response
      let fallbackText = '';
      const qLower = q.toLowerCase();
      if (qLower.includes('leave') || qLower.includes('casual') || qLower.includes('sick')) {
        fallbackText = 'Under ZKC India Leave Policy (2026 Revision):\n• Casual Leave (CL): 12 days/year.\n• Sick Leave (SL): 10 days/year.\n• Earned Leave (EL): 18 days/year, accrues 1.5 days/month, encashable up to 30 days.\n• All leave requests follow the 4-tier approval flow (Manager -> HOD -> HR -> Finance).';
      } else if (qLower.includes('gratuity')) {
        fallbackText = 'Statutory Gratuity is computed as:\n(15 × Last Drawn Basic Salary × Years of Continuous Service) / 26.\nEligibility requires a minimum of 5 continuous years of service under the Payment of Gratuity Act, 1972.';
      } else if (qLower.includes('tool') || qLower.includes('gate pass')) {
        fallbackText = 'Lab Equipment Transit Protocol:\n• High-value equipment (Fluke multimeters, Megger testers, drills) require a Tool Gate Pass signed by the HOD and Security.\n• All testing tools adhere to ISO/IEC 17025 and NABL annual calibration cycles.';
      } else {
        fallbackText = `Regarding "${q}": For specific policy clarifications, approvals, or payroll adjustments, please submit a request through the respective module or email hr-support@zkcindia.com.`;
      }

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        text: fallbackText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              AI HR COPILOT & POLICY INTELLIGENCE
            </span>
            <span className="text-xs text-slate-400">· Grounded in Indian Labour Laws & ZKC Bylaws</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ZKC HR Copilot Policy Engine
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ask natural language questions about statutory benefits, lab safety policies, leave quotas, or employee lookups
          </p>
        </div>
      </div>

      {/* Main Chat Interface */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col h-[600px] overflow-hidden">
        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.sender === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.sender === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white shrink-0 shadow-xs">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-xl p-3.5 rounded-2xl space-y-1 ${
                  msg.sender === 'user'
                    ? 'bg-emerald-600 text-white rounded-tr-none'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-none border border-slate-200 dark:border-slate-700/60'
                }`}
              >
                <div className="whitespace-pre-line leading-relaxed">{msg.text}</div>
                <div
                  className={`text-[9px] font-mono ${
                    msg.sender === 'user' ? 'text-emerald-200 text-right' : 'text-slate-400'
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>

              {msg.sender === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-slate-800 flex items-center justify-center text-white shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-slate-400 animate-pulse">
              <Bot className="w-4 h-4 text-emerald-500" />
              <span>Analyzing HR policy documents & labor law rules...</span>
            </div>
          )}
        </div>

        {/* Quick Prompts Bar */}
        <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto text-[11px]">
          <span className="text-slate-400 shrink-0 font-semibold">Suggested:</span>
          {quickPrompts.map((p, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(p)}
              className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 whitespace-nowrap transition-colors"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask ZKC HR Copilot (e.g., 'What is the notice period for engineers?')..."
            className="flex-1 px-4 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <button
            onClick={() => handleSend()}
            disabled={!inputQuery.trim() || isLoading}
            className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors shadow-xs"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
