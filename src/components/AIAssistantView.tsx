import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Send,
  Paperclip,
  Plus,
  Trash2,
  Code2,
  Bot,
  Globe,
  Briefcase,
  Search,
  Megaphone,
  Palette,
  Film,
  Calculator,
  Shield,
  Headphones,
  CheckSquare,
  Workflow,
  Lock,
  MessageSquare,
  X,
  ArrowRightLeft,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  deleteDoc,
  where,
} from 'firebase/firestore';
import { db, getAuthHeaders } from '../lib/firebase.ts';
import { OperationType, handleFirestoreError } from '../lib/firestoreError.ts';
import { useAuth } from '../context/AuthContext.tsx';
import agentMatrixImg from '../assets/images/agent_neural_matrix_1797162346240.jpg';
import type { AgentDefinition } from '../data/seedCatalog.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  agentName?: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  agentId: string;
  model: string;
  messageCount: number;
  lastMessage: string;
}

interface AIAssistantViewProps {
  mode: 'assistant' | 'agents';
  agents: AgentDefinition[];
  initialAgentId?: string;
  onUpgradeClick: () => void;
}

function getAgentIcon(key: string) {
  const map: Record<string, React.ComponentType<{ className?: string }>> = {
    code: Code2,
    bot: Bot,
    globe: Globe,
    briefcase: Briefcase,
    search: Search,
    megaphone: Megaphone,
    palette: Palette,
    film: Film,
    calculator: Calculator,
    shield: Shield,
    headphones: Headphones,
    'check-square': CheckSquare,
    workflow: Workflow,
  };
  return map[key] || Sparkles;
}

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  mode,
  agents,
  initialAgentId,
  onUpgradeClick,
}) => {
  const { user, firebaseUser, isAdmin, isSubscriber, platformConfig, openLoginMenu } = useAuth();
  const signIn = () => openLoginMenu('new_user');
  const [activeTab, setActiveTab] = useState<'assistant' | 'agents'>(mode);
  const [selectedAgent, setSelectedAgent] = useState<AgentDefinition | null>(() => {
    if (initialAgentId) return agents.find((a) => a.id === initialAgentId) || null;
    return null;
  });
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<'en' | 'sw' | 'fr'>('en');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    base64Data?: string;
    textContent?: string;
  } | null>(null);

  // Daily local usage tracker (keyed by YYYY-MM-DD + uid)
  const usageKey = `bush_brain_usage_${new Date().toISOString().slice(0, 10)}_${user?.uid || 'guest'}`;
  const [usageCount, setUsageCount] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(usageKey) || '0') || 0;
    } catch {
      return 0;
    }
  });

  // Admin: Add Custom Agent modal
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentCategory, setNewAgentCategory] = useState('Automation');
  const [newAgentPrompt, setNewAgentPrompt] = useState('');
  const [newAgentTier, setNewAgentTier] = useState<'FREE' | 'SUBSCRIBER' | 'ADMIN'>('SUBSCRIBER');
  const [newAgentLimit, setNewAgentLimit] = useState(50);
  const [savingAgent, setSavingAgent] = useState(false);

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

  useEffect(() => {
    if (initialAgentId) {
      const found = agents.find((a) => a.id === initialAgentId);
      if (found) {
        setSelectedAgent(found);
        setActiveTab('assistant');
      }
    }
  }, [initialAgentId, agents]);

  // Load user's conversations (Firestore when Firebase user is active, localStorage fallback otherwise)
  useEffect(() => {
    if (!user) {
      setConversations([]);
      return;
    }
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(`bwd_local_convs_${user.uid}`);
        const parsed = raw ? (JSON.parse(raw) as Array<ConversationSummary & { messages?: ChatMessage[] }>) : [];
        setConversations(parsed);
      } catch {
        setConversations([]);
      }
      return;
    }
    const loadConversations = async () => {
      try {
        const q = query(
          collection(db, 'ai_conversations'),
          where('ownerUid', '==', user.uid),
          orderBy('updatedAt', 'desc'),
          limit(20),
        );
        const snap = await getDocs(q);
        setConversations(snap.docs.map((d) => d.data() as ConversationSummary));
      } catch {
        // Ignore on empty initial index state
      }
    };
    void loadConversations();
  }, [user, firebaseUser]);

  const loadMessages = async (convId: string) => {
    if (!user) return;
    setActiveConvId(convId);
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(`bwd_local_msgs_${user.uid}_${convId}`);
        setMessages(raw ? (JSON.parse(raw) as ChatMessage[]) : []);
      } catch {
        setMessages([]);
      }
      return;
    }
    try {
      const q = query(
        collection(db, 'ai_conversations', convId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(50),
      );
      const snap = await getDocs(q);
      setMessages(snap.docs.map((d) => d.data() as ChatMessage));
    } catch {
      setMessages([]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_500_000) {
      setErrorMsg('Please select a file smaller than 2.5 MB.');
      return;
    }

    if (file.type.startsWith('text/') || /\.(ts|tsx|js|jsx|py|json|md|csv|txt|html|css)$/i.test(file.name)) {
      const textContent = await file.text();
      setAttachment({ name: file.name, mimeType: file.type || 'text/plain', textContent });
    } else {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const base64Data = btoa(binary);
      setAttachment({ name: file.name, mimeType: file.type || 'application/octet-stream', base64Data });
    }
  };

  const handleSend = async (e?: React.FormEvent, overridePrompt?: string, overrideAgent?: AgentDefinition | null) => {
    if (e) e.preventDefault();
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText || sending) return;
    setErrorMsg('');

    const agent = overrideAgent !== undefined ? overrideAgent : selectedAgent;
    if (agent) {
      if (agent.tierRequired === 'ADMIN' && !isAdmin) {
        setErrorMsg('This BUSH BRAIN agent is restricted to platform administrators.');
        return;
      }
      if (agent.tierRequired === 'SUBSCRIBER' && !isSubscriber) {
        setErrorMsg(`Pro access required for ${agent.name}. Upgrade to Pro to unlock.`);
        return;
      }
      if (!isAdmin && usageCount >= agent.dailyLimit) {
        setErrorMsg(`Daily quota (${agent.dailyLimit}/day) reached for ${agent.name}. Upgrade for higher limits.`);
        return;
      }
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: promptText,
      model: agent?.model || platformConfig.defaultAiModel,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overridePrompt) setInput('');
    setSending(true);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          prompt: promptText,
          history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
          systemInstruction: agent?.systemPrompt,
          provider: platformConfig.defaultAiProvider,
          model: agent?.model || platformConfig.defaultAiModel,
          language,
          tierRequired: agent?.tierRequired || 'FREE',
          hasActivePass: isSubscriber,
          attachment: attachment || undefined,
        }),
      });

      const data = (await res.json()) as { text?: string; model?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'BUSH BRAIN returned an error.');
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: data.text || 'No response received.',
        model: data.model || platformConfig.defaultAiModel,
        agentName: agent?.name || 'BUSH BRAIN',
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setAttachment(null);

      const nextCount = usageCount + 1;
      setUsageCount(nextCount);
      try {
        localStorage.setItem(usageKey, String(nextCount));
      } catch {
        // ignore storage quota errors
      }

      if (user) {
        const convId = activeConvId || `conv-${Date.now().toString(36)}`;
        const summary: ConversationSummary = {
          id: convId,
          title: promptText.slice(0, 60),
          agentId: agent?.id || 'bush-brain-core',
          model: assistantMsg.model,
          messageCount: nextHistory.length + 1,
          lastMessage: assistantMsg.content.slice(0, 160),
        };

        if (firebaseUser) {
          const convRef = doc(db, 'ai_conversations', convId);
          const convPayload: Record<string, unknown> = {
            ...summary,
            ownerUid: user.uid,
            updatedAt: serverTimestamp(),
          };
          if (!activeConvId) {
            convPayload.createdAt = serverTimestamp();
          }
          await setDoc(convRef, convPayload, { merge: Boolean(activeConvId) });
          await setDoc(doc(db, 'ai_conversations', convId, 'messages', userMsg.id), {
            id: userMsg.id,
            role: userMsg.role,
            content: userMsg.content,
            model: userMsg.model,
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'ai_conversations', convId, 'messages', assistantMsg.id), {
            id: assistantMsg.id,
            role: assistantMsg.role,
            content: assistantMsg.content,
            model: assistantMsg.model,
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          try {
            const nextMsgs = [...messages, userMsg, assistantMsg];
            localStorage.setItem(`bwd_local_msgs_${user.uid}_${convId}`, JSON.stringify(nextMsgs));
            const nextList = [summary, ...conversations.filter((c) => c.id !== convId)].slice(0, 20);
            localStorage.setItem(`bwd_local_convs_${user.uid}`, JSON.stringify(nextList));
          } catch {
            // ignore storage errors
          }
        }

        if (!activeConvId) {
          setActiveConvId(convId);
          setConversations((prev) => [summary, ...prev]);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach BUSH BRAIN.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConv = async (convId: string) => {
    if (!user) return;
    try {
      if (firebaseUser) {
        await deleteDoc(doc(db, 'ai_conversations', convId));
      } else {
        const nextList = conversations.filter((c) => c.id !== convId);
        localStorage.setItem(`bwd_local_convs_${user.uid}`, JSON.stringify(nextList));
        localStorage.removeItem(`bwd_local_msgs_${user.uid}_${convId}`);
      }
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      if (firebaseUser) {
        handleFirestoreError(err, OperationType.DELETE, `ai_conversations/${convId}`);
      }
    }
  };

  const handleCreateCustomAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    if (!firebaseUser) {
      setErrorMsg('Sign in with your verified Google Admin account to publish custom agents to Firestore.');
      return;
    }
    setSavingAgent(true);
    const id = `agent-${newAgentName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${Date.now().toString(36)}`;
    try {
      await setDoc(doc(db, 'ai_agents', id), {
        id,
        name: newAgentName.trim(),
        description: newAgentDesc.trim(),
        iconKey: 'sparkles',
        category: newAgentCategory.trim(),
        systemPrompt: newAgentPrompt.trim(),
        model: platformConfig.defaultAiModel,
        tierRequired: newAgentTier,
        dailyLimit: Number(newAgentLimit) || 50,
        isAvailable: true,
        isCustom: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowAddAgent(false);
      setNewAgentName('');
      setNewAgentDesc('');
      setNewAgentPrompt('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `ai_agents/${id}`);
    } finally {
      setSavingAgent(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#040711] border border-[#00F0FF]/20">
          <button
            type="button"
            onClick={() => setActiveTab('assistant')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'assistant'
                ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            BUSH BRAIN AI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('agents')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'agents'
                ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            BUSH BRAIN Agent Centre ({agents.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span className="tabular-nums">
            Today: <strong className="font-mono text-[#00F0FF]">{usageCount}</strong> requests
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Engine: <span className="text-[#00F0FF] font-medium capitalize">{platformConfig.defaultAiProvider}</span> ·{' '}
            <span className="font-mono text-slate-300">{platformConfig.defaultAiModel}</span>
          </span>
          {activeTab === 'agents' && isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddAgent(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] text-xs font-semibold hover:brightness-110 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Agent
            </button>
          )}
        </div>
      </div>

      {activeTab === 'assistant' ? (
        <div className="grid lg:grid-cols-12 gap-5 items-stretch">
          {/* History & Agent Delegation Sidebar */}
          <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-[#00F0FF]/20 bg-[#090F22]/90 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setActiveConvId(null);
                  setMessages([]);
                  setSelectedAgent(null);
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New BUSH BRAIN Thread
              </button>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Active BUSH BRAIN Agent</label>
                <select
                  value={selectedAgent?.id || ''}
                  onChange={(e) => {
                    const found = agents.find((a) => a.id === e.target.value) || null;
                    setSelectedAgent(found);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#060913] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="">BUSH BRAIN Core (General Intelligence)</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.tierRequired})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Response Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'en' | 'sw' | 'fr')}
                  className="w-full px-3 py-2 rounded-lg bg-[#060913] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="en">English</option>
                  <option value="sw">Kiswahili</option>
                  <option value="fr">Français</option>
                </select>
              </div>

              {/* Quick Agent Delegation */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-cyan-400" />
                  Delegate Task to Specialist
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {agents.slice(0, 6).map((a) => {
                    const active = selectedAgent?.id === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedAgent(a)}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium truncate text-left border cursor-pointer ${
                          active
                            ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                            : 'bg-white/5 border-white/5 text-slate-300 hover:text-white'
                        }`}
                      >
                        {a.name.replace(/^BUSH BRAIN\s+/i, '')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <p className="text-xs font-medium text-slate-400">Saved History</p>
                {!user ? (
                  <button
                    type="button"
                    onClick={() => openLoginMenu('new_user')}
                    className="text-xs text-cyan-300 hover:underline cursor-pointer"
                  >
                    Sign in to save history
                  </button>
                ) : conversations.length === 0 ? (
                  <p className="text-xs text-slate-500">No saved threads yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {conversations.map((c) => (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs ${
                          activeConvId === c.id
                            ? 'bg-cyan-500/15 border-cyan-400/35 text-white'
                            : 'bg-white/5 border-white/5 text-slate-300 hover:border-white/15'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void loadMessages(c.id)}
                          className="text-left min-w-0 flex-1 truncate cursor-pointer"
                        >
                          {c.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteConv(c.id)}
                          aria-label="Delete conversation"
                          className="text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-[#00F0FF]/25">
              <img
                src={agentMatrixImg}
                alt="BUSH BRAIN Neural Command Matrix"
                referrerPolicy="no-referrer"
                className="w-full h-24 object-cover"
              />
            </div>
          </aside>

          {/* Chat Workspace */}
          <div className="lg:col-span-8 xl:col-span-9 rounded-2xl neon-panel bg-[#090F22]/90 flex flex-col min-h-[540px] max-h-[75vh]">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-lg font-semibold text-white">
                  {selectedAgent ? selectedAgent.name : 'BUSH BRAIN'}
                </h1>
                <p className="text-xs text-slate-400">
                  {selectedAgent
                    ? selectedAgent.description
                    : 'Central intelligence hub · coding, technical research, file analysis, and agent delegation.'}
                </p>
              </div>
              {selectedAgent && selectedAgent.tierRequired === 'SUBSCRIBER' && !isSubscriber && (
                <button
                  type="button"
                  onClick={onUpgradeClick}
                  className="px-3.5 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 whitespace-nowrap cursor-pointer"
                >
                  Unlock Pro Access
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-5">
                  <MessageSquare className="w-9 h-9 text-cyan-400" />
                  <div className="space-y-1.5 max-w-md">
                    <h2 className="font-display text-base font-semibold text-white">
                      Ask {selectedAgent ? selectedAgent.name : 'BUSH BRAIN'}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Upload code, documents, or images, delegate to any BUSH BRAIN specialist, or pick a prompt below.
                    </p>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5 max-w-xl w-full">
                    {[
                      'Build a responsive React dashboard card with Tailwind CSS',
                      'Audit an Express API endpoint for input validation and rate limiting',
                      'Design a BWD-XMD V2.0 WhatsApp customer support command workflow',
                      'Create a 7-day technical study schedule with practice problems',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => void handleSend(undefined, sample)}
                        className="text-left p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 hover:border-cyan-400/40 hover:text-white transition-colors cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-cyan-500/20 border border-cyan-400/35 text-white'
                          : 'bg-[#060913] border border-white/10 text-slate-200'
                      }`}
                    >
                      {m.role === 'assistant' && m.agentName && (
                        <p className="text-[11px] font-mono text-cyan-300 mb-1">
                          {m.agentName} · {m.model}
                        </p>
                      )}
                      {m.content}
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 bg-[#060913] border border-white/10 text-xs text-cyan-300">
                    BUSH BRAIN is thinking...
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="mx-6 mb-3 px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-3">
                <span>{errorMsg}</span>
                {(errorMsg.includes('Pro') || errorMsg.includes('Subscriber')) && (
                  <button
                    type="button"
                    onClick={onUpgradeClick}
                    className="underline font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Unlock Pro Access
                  </button>
                )}
              </div>
            )}

            <form onSubmit={(e) => void handleSend(e)} className="p-4 border-t border-white/10 space-y-2">
              {attachment && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-400/25 text-xs text-cyan-200">
                  <span className="truncate">Attached: {attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-slate-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-cyan-300 cursor-pointer shrink-0">
                  <Paperclip className="w-4 h-4" />
                  <input type="file" onChange={(e) => void handleFileChange(e)} className="hidden" />
                </label>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Message ${selectedAgent ? selectedAgent.name : 'BUSH BRAIN'}...`}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* BUSH BRAIN AI Agent Centre */
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white">BUSH BRAIN — AI Agent Centre</h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                Specialized domain agents powered by BUSH BRAIN. Each agent carries custom system expertise, model routing, and role-based limits.
              </p>
            </div>
            <span className="font-mono text-xs text-cyan-300 tabular-nums shrink-0">
              {agents.filter((a) => a.isAvailable).length} / {agents.length} Active
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {agents.map((agent) => {
              const Icon = getAgentIcon(agent.iconKey);
              const hasAccess =
                agent.tierRequired === 'FREE' ||
                (agent.tierRequired === 'SUBSCRIBER' && isSubscriber) ||
                (agent.tierRequired === 'ADMIN' && isAdmin);

              return (
                <article
                  key={agent.id}
                  className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center text-cyan-300">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {agent.category} · {agent.tierRequired}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">{agent.name}</h3>
                      <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                        {agent.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
                    <span className="text-xs text-slate-400 tabular-nums">
                      Limit: {isAdmin ? 'Unlimited' : `${agent.dailyLimit}/day`} ·{' '}
                      {agent.isAvailable ? 'Ready' : 'Paused'}
                    </span>
                    {hasAccess ? (
                      <button
                        type="button"
                        disabled={!agent.isAvailable}
                        onClick={() => {
                          setSelectedAgent(agent);
                          setActiveTab('assistant');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
                      >
                        Launch
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onUpgradeClick}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 border border-cyan-400/30 text-xs font-medium text-cyan-200 hover:bg-cyan-500/15 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Unlock
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Admin Add Agent Modal */}
      {showAddAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0B1222] border border-white/15 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Add BUSH BRAIN Custom Agent</h2>
              <button
                type="button"
                onClick={() => setShowAddAgent(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateCustomAgent(e)} className="space-y-3.5">
              <input
                required
                minLength={2}
                value={newAgentName}
                onChange={(e) => setNewAgentName(e.target.value)}
                placeholder="Agent Name (e.g. BUSH BRAIN LEGAL)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              />
              <div className="grid grid-cols-3 gap-3">
                <input
                  required
                  value={newAgentCategory}
                  onChange={(e) => setNewAgentCategory(e.target.value)}
                  placeholder="Category"
                  className="px-3 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                />
                <select
                  value={newAgentTier}
                  onChange={(e) => setNewAgentTier(e.target.value as 'FREE' | 'SUBSCRIBER' | 'ADMIN')}
                  className="px-3 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                >
                  <option value="FREE">FREE</option>
                  <option value="SUBSCRIBER">SUBSCRIBER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={newAgentLimit}
                  onChange={(e) => setNewAgentLimit(Number(e.target.value))}
                  className="px-3 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                />
              </div>
              <textarea
                required
                minLength={4}
                rows={2}
                value={newAgentDesc}
                onChange={(e) => setNewAgentDesc(e.target.value)}
                placeholder="Short marketplace description"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              />
              <textarea
                required
                minLength={10}
                rows={4}
                value={newAgentPrompt}
                onChange={(e) => setNewAgentPrompt(e.target.value)}
                placeholder="System instruction defining the agent's expertise and behavior..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAgent(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-sm text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAgent}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {savingAgent ? 'Saving...' : 'Create Agent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
