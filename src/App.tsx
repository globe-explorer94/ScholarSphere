import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  BookOpen, 
  FileText, 
  Layout, 
  Table, 
  Search, 
  MessageSquare, 
  Plus, 
  Trash2, 
  Save, 
  ChevronRight, 
  ChevronLeft, 
  LogOut, 
  User as UserIcon,
  Sparkles,
  Send,
  Loader2,
  ExternalLink,
  StickyNote,
  Menu,
  X,
  Mail,
  GraduationCap,
  Clock,
  LayoutDashboard,
  Presentation,
  Table2,
  Link as LinkIcon,
  CheckSquare,
  Moon,
  Sun,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  getDoc,
  getDocs,
  serverTimestamp,
  orderBy,
  limit,
  getDocFromServer,
  writeBatch
} from 'firebase/firestore';
import { GoogleGenAI } from "@google/genai";
import { auth, db } from './firebase';
import { DocType, Document, ResearchItem, UserProfile, Sphere, GoogleWorkspaceLink, ChatMessage, Task, Presence, Exam } from './types';
import ReactMarkdown from 'react-markdown';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  // In a real app, we might show a toast here
}

// --- Components ---

const Modal = ({ isOpen, onClose, title, children }: { isOpen: boolean, onClose: () => void, title: string, children: React.ReactNode }) => (
  <AnimatePresence>
    {isOpen && (
      <>
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100]"
        />
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl z-[101] overflow-hidden border border-slate-200 dark:border-slate-800"
        >
          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
            <h3 className="font-bold text-xl text-slate-900 dark:text-slate-100">{title}</h3>
            <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-400 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6">
            {children}
          </div>
        </motion.div>
      </>
    )}
  </AnimatePresence>
);

const SidebarItem = ({ 
  icon: Icon, 
  label, 
  active, 
  onClick, 
  collapsed 
}: { 
  icon: any, 
  label: string, 
  active: boolean, 
  onClick: () => void,
  collapsed: boolean
}) => (
  <button
    onClick={onClick}
    className={cn(
      "flex items-center w-full p-3 rounded-lg transition-all duration-200 group",
      active 
        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 dark:shadow-none" 
        : "text-slate-600 dark:text-slate-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400"
    )}
  >
    <Icon className={cn("w-5 h-5", collapsed ? "mx-auto" : "mr-3")} />
    {!collapsed && <span className="font-medium text-sm">{label}</span>}
  </button>
);

const Card = ({ children, className, onClick }: { children: React.ReactNode, className?: string, onClick?: () => void }) => (
  <div 
    onClick={onClick}
    className={cn("bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden", className)}
  >
    {children}
  </div>
);

const RichTextEditor = ({ content, onChange }: { content: string, onChange: (val: string) => void }) => {
  const editor = useEditor({
    extensions: [StarterKit, Underline, Link, TextAlign.configure({ types: ['heading', 'paragraph'] })],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });

  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  if (!editor) return null;

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col h-full bg-white dark:bg-slate-900">
      <div className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 p-2 flex flex-wrap gap-1">
        <button onClick={() => editor.chain().focus().toggleBold().run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive('bold') && "bg-slate-200 dark:bg-slate-700")}>B</button>
        <button onClick={() => editor.chain().focus().toggleItalic().run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive('italic') && "bg-slate-200 dark:bg-slate-700")}>I</button>
        <button onClick={() => editor.chain().focus().toggleUnderline().run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive('underline') && "bg-slate-200 dark:bg-slate-700")}>U</button>
        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1" />
        <button onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive('heading', { level: 1 }) && "bg-slate-200 dark:bg-slate-700")}>H1</button>
        <button onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive('heading', { level: 2 }) && "bg-slate-200 dark:bg-slate-700")}>H2</button>
        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1" />
        <button onClick={() => editor.chain().focus().setTextAlign('left').run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive({ textAlign: 'left' }) && "bg-slate-200 dark:bg-slate-700")}>Left</button>
        <button onClick={() => editor.chain().focus().setTextAlign('center').run()} className={cn("p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200", editor.isActive({ textAlign: 'center' }) && "bg-slate-200 dark:bg-slate-700")}>Center</button>
      </div>
      <EditorContent editor={editor} className="flex-1 overflow-y-auto p-4 prose prose-sm dark:prose-invert max-w-none focus:outline-none" />
    </div>
  );
};

const SlideEditor = ({ content, onChange }: { content: string, onChange: (val: string) => void }) => {
  const slides = useMemo(() => {
    try { return JSON.parse(content || '[]'); } catch { return []; }
  }, [content]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const updateSlide = (idx: number, updates: any) => {
    const newSlides = [...slides];
    newSlides[idx] = { ...newSlides[idx], ...updates };
    onChange(JSON.stringify(newSlides));
  };

  const addSlide = () => {
    const newSlides = [...slides, { title: 'New Slide', content: '' }];
    onChange(JSON.stringify(newSlides));
    setActiveSlideIdx(newSlides.length - 1);
  };

  const removeSlide = (idx: number) => {
    if (slides.length <= 1) return;
    const newSlides = slides.filter((_: any, i: number) => i !== idx);
    onChange(JSON.stringify(newSlides));
    setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
  };

  return (
    <div className="flex h-full gap-4 overflow-hidden">
      <div className="w-48 flex flex-col gap-2 overflow-y-auto pr-2">
        {slides.map((slide: any, idx: number) => (
          <div key={idx} className="relative group">
            <button 
              onClick={() => setActiveSlideIdx(idx)}
              className={cn("w-full p-4 border rounded-lg text-left text-xs transition-all", activeSlideIdx === idx ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-900/20" : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500")}
            >
              <div className="font-bold mb-1 truncate text-slate-900 dark:text-slate-100">{slide.title}</div>
              <div className="text-slate-400 dark:text-slate-500 truncate text-[10px]">{slide.content}</div>
            </button>
            <button 
              onClick={() => removeSlide(idx)}
              className="absolute -top-1 -right-1 p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        <button onClick={addSlide} className="p-4 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-slate-400 hover:border-indigo-300 hover:text-indigo-600 flex items-center justify-center">
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col shadow-inner overflow-hidden">
        <input 
          value={slides[activeSlideIdx]?.title || ''}
          onChange={(e) => updateSlide(activeSlideIdx, { title: e.target.value })}
          className="text-2xl font-bold mb-4 border-none focus:ring-0 p-0 bg-transparent text-slate-900 dark:text-slate-100"
          placeholder="Slide Title"
        />
        <textarea 
          value={slides[activeSlideIdx]?.content || ''}
          onChange={(e) => updateSlide(activeSlideIdx, { content: e.target.value })}
          className="flex-1 border-none focus:ring-0 p-0 resize-none text-slate-600 dark:text-slate-400 leading-relaxed bg-transparent"
          placeholder="Slide content..."
        />
      </div>
    </div>
  );
};

const SheetEditor = ({ content, onChange }: { content: string, onChange: (val: string) => void }) => {
  const rows = useMemo(() => {
    try { return JSON.parse(content || '[["", "", ""], ["", "", ""], ["", "", ""]]'); } catch { return [[]]; }
  }, [content]);

  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    const newRows = [...rows];
    newRows[rIdx][cIdx] = val;
    onChange(JSON.stringify(newRows));
  };

  const addRow = () => {
    const newRows = [...rows, new Array(rows[0].length).fill('')];
    onChange(JSON.stringify(newRows));
  };

  const addCol = () => {
    const newRows = rows.map((r: string[]) => [...r, '']);
    onChange(JSON.stringify(newRows));
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex gap-2 mb-4">
        <button onClick={addRow} className="px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded text-xs hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center"><Plus className="w-3 h-3 mr-1" /> Row</button>
        <button onClick={addCol} className="px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded text-xs hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center"><Plus className="w-3 h-3 mr-1" /> Column</button>
      </div>
      <div className="flex-1 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
        <table className="w-full border-collapse">
          <tbody>
            {rows.map((row: string[], rIdx: number) => (
              <tr key={rIdx}>
                {row.map((cell: string, cIdx: number) => (
                  <td key={cIdx} className="border border-slate-200 dark:border-slate-800 p-0 min-w-[120px]">
                    <input 
                      value={cell}
                      onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                      className="w-full p-2 text-sm border-none focus:ring-2 focus:ring-indigo-500 focus:ring-inset bg-transparent text-slate-900 dark:text-slate-100"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const DocumentCard = ({ doc: d, onClick }: { doc: Document, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className="w-full flex items-center p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500 hover:shadow-sm transition-all text-left group"
  >
    <div className={cn(
      "p-2 rounded-lg mr-4",
      d.type === 'doc' ? "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" :
      d.type === 'sheet' ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" :
      d.type === 'slide' ? "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" : 
      d.type === 'email' ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400"
    )}>
      {d.type === 'doc' ? <FileText className="w-5 h-5" /> :
       d.type === 'sheet' ? <Table2 className="w-5 h-5" /> :
       d.type === 'slide' ? <Presentation className="w-5 h-5" /> : 
       d.type === 'email' ? <Mail className="w-5 h-5" /> : <StickyNote className="w-5 h-5" />}
    </div>
    <div className="flex-1 min-w-0">
      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{d.title}</p>
      <p className="text-xs text-slate-400 dark:text-slate-500">Updated {new Date(d.updatedAt).toLocaleDateString()}</p>
    </div>
    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-indigo-400 transition-colors" />
  </button>
);

const TaskCard = ({ task, onStatusChange, onDelete }: { task: Task, onStatusChange: (id: string, s: any) => void, onDelete: (id: string) => void }) => (
  <div className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-all group">
    <div className="flex items-start justify-between mb-2">
      <div className={cn(
        "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
        task.priority === 'high' ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" :
        task.priority === 'medium' ? "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" :
        "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
      )}>
        {task.priority}
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button 
          onClick={() => onDelete(task.id)}
          className="p-1 text-slate-400 hover:text-red-500 rounded transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
    <h5 className="font-bold text-slate-900 dark:text-slate-100 mb-1">{task.title}</h5>
    {task.description && <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 line-clamp-2">{task.description}</p>}
    
    <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-50 dark:border-slate-700/50">
      <div className="flex items-center gap-2">
        {task.dueDate && (
          <div className="flex items-center text-[10px] text-slate-400 dark:text-slate-500">
            <Calendar className="w-3 h-3 mr-1" />
            {new Date(task.dueDate).toLocaleDateString()}
          </div>
        )}
      </div>
      <select 
        value={task.status}
        onChange={(e) => onStatusChange(task.id, e.target.value as any)}
        className="text-[10px] font-bold bg-slate-50 dark:bg-slate-900 border-none rounded px-2 py-1 text-slate-600 dark:text-slate-400 focus:ring-1 focus:ring-indigo-500 outline-none cursor-pointer"
      >
        <option value="todo">To Do</option>
        <option value="in-progress">In Progress</option>
        <option value="done">Done</option>
      </select>
    </div>
  </div>
);

const ExamCard = ({ exam, onGenerate, onDelete }: { exam: Exam, onGenerate: (id: string) => void, onDelete: (id: string) => void }) => {
  const daysLeft = Math.ceil((new Date(exam.date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
  const isUrgent = daysLeft <= 7;
  
  return (
    <div className={cn(
      "p-6 bg-white dark:bg-slate-800 rounded-2xl border transition-all group relative overflow-hidden",
      isUrgent ? "border-rose-200 dark:border-rose-900 shadow-rose-50 dark:shadow-rose-950/20" : "border-slate-200 dark:border-slate-700 shadow-sm"
    )}>
      {isUrgent && <div className="absolute top-0 right-0 w-20 h-20 bg-rose-500/10 rounded-full -mr-10 -mt-10" />}
      
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg",
            isUrgent ? "bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400"
          )}>
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 dark:text-slate-100">{exam.title}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">{new Date(exam.date).toLocaleDateString()}</p>
          </div>
        </div>
        <button onClick={() => onDelete(exam.id)} className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 rounded-md transition-all">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      
      <div className="flex items-center justify-between mb-6">
        <div className="text-center flex-1">
          <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{daysLeft}</p>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Days Left</p>
        </div>
        <div className="w-px h-8 bg-slate-100 dark:bg-slate-700" />
        <div className="text-center flex-1">
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {isUrgent ? "CRITICAL" : "PREPARING"}
          </p>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status</p>
        </div>
      </div>
      
      <button 
        onClick={() => onGenerate(exam.id)}
        className="w-full py-2.5 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-bold text-xs rounded-xl hover:bg-indigo-600 hover:text-white transition-all flex items-center justify-center gap-2"
      >
        <Sparkles className="w-3.5 h-3.5" />
        {exam.studyPlan ? "Update Study Plan" : "Generate Study Plan"}
      </button>
      
      {exam.studyPlan && (
        <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 max-h-40 overflow-y-auto">
          <div className="prose prose-xs dark:prose-invert">
            <ReactMarkdown>{exam.studyPlan}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
};

const EmailEditor = ({ doc: emailDoc, onUpdate }: { doc: Document, onUpdate: (updates: any) => void }) => {
  return (
    <div className="flex flex-col h-full gap-4">
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center border-b border-slate-100 dark:border-slate-800 py-2">
          <span className="text-slate-400 dark:text-slate-500 text-sm w-16">To:</span>
          <input 
            value={emailDoc.metadata?.to || ''}
            onChange={(e) => onUpdate({ metadata: { ...emailDoc.metadata, to: e.target.value } })}
            className="flex-1 border-none focus:ring-0 text-sm bg-transparent text-slate-900 dark:text-slate-100"
            placeholder="recipient@example.com"
          />
        </div>
        <div className="flex items-center border-b border-slate-100 dark:border-slate-800 py-2">
          <span className="text-slate-400 dark:text-slate-500 text-sm w-16">Subject:</span>
          <input 
            value={emailDoc.metadata?.subject || ''}
            onChange={(e) => onUpdate({ metadata: { ...emailDoc.metadata, subject: e.target.value } })}
            className="flex-1 border-none focus:ring-0 text-sm font-medium bg-transparent text-slate-900 dark:text-slate-100"
            placeholder="Subject"
          />
        </div>
      </div>
      <div className="flex-1 min-h-0">
        <RichTextEditor content={emailDoc.content} onChange={(val) => onUpdate({ content: val })} />
      </div>
      <div className="flex justify-end">
        <button 
          onClick={() => alert(`Email sent to ${emailDoc.metadata?.to}!`)}
          className="flex items-center px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all"
        >
          <Send className="w-4 h-4 mr-2" /> Send Email
        </button>
      </div>
    </div>
  );
};

const CalendarView = ({ tasks }: { tasks: Task[] }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();
  
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  
  const days = daysInMonth(year, month);
  const startDay = firstDayOfMonth(year, month);
  
  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  
  const monthName = currentDate.toLocaleString('default', { month: 'long' });
  
  const tasksByDay = useMemo(() => {
    const map: Record<number, Task[]> = {};
    tasks.forEach(task => {
      if (task.dueDate) {
        const date = new Date(task.dueDate);
        if (date.getFullYear() === year && date.getMonth() === month) {
          const day = date.getDate();
          if (!map[day]) map[day] = [];
          map[day].push(task);
        }
      }
    });
    return map;
  }, [tasks, year, month]);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
      <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
        <div className="flex items-center gap-4">
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">{monthName} {year}</h3>
          <div className="flex items-center bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-1">
            <button onClick={prevMonth} className="p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded text-slate-500 transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={nextMonth} className="p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded text-slate-500 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-red-500" /> High
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-amber-500" /> Medium
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-blue-500" /> Low
          </div>
        </div>
      </div>
      
      <div className="flex-1 overflow-auto">
        <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
            <div key={day} className="py-3 text-center text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider border-r border-slate-100 dark:border-slate-800 last:border-r-0">
              {day}
            </div>
          ))}
        </div>
        
        <div className="grid grid-cols-7 auto-rows-fr h-full min-h-[600px]">
          {Array.from({ length: startDay }).map((_, i) => (
            <div key={`empty-${i}`} className="p-2 border-r border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30" />
          ))}
          
          {Array.from({ length: days }).map((_, i) => {
            const day = i + 1;
            const dayTasks = tasksByDay[day] || [];
            const isToday = new Date().toDateString() === new Date(year, month, day).toDateString();
            
            return (
              <div key={day} className={cn(
                "p-2 border-r border-b border-slate-100 dark:border-slate-800 min-h-[120px] transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/30",
                isToday && "bg-indigo-50/30 dark:bg-indigo-900/10"
              )}>
                <div className="flex justify-between items-start mb-2">
                  <span className={cn(
                    "text-sm font-medium w-7 h-7 flex items-center justify-center rounded-full transition-colors",
                    isToday ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-400"
                  )}>
                    {day}
                  </span>
                </div>
                <div className="space-y-1">
                  {dayTasks.map(task => (
                    <div 
                      key={task.id} 
                      className={cn(
                        "text-[10px] p-1.5 rounded border truncate cursor-pointer transition-all hover:scale-[1.02]",
                        task.priority === 'high' ? "bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800/50 text-red-700 dark:text-red-400" :
                        task.priority === 'medium' ? "bg-amber-50 dark:bg-amber-900/20 border-amber-100 dark:border-amber-800/50 text-amber-700 dark:text-amber-400" :
                        "bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-800/50 text-blue-700 dark:text-blue-400"
                      )}
                      title={task.title}
                    >
                      {task.title}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'docs' | 'slides' | 'sheets' | 'research' | 'notes' | 'emails' | 'workspace' | 'chat' | 'tasks' | 'calendar' | 'exams'>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [aiSidebarOpen, setAiSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' || 
        (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });
  
  const [spheres, setSpheres] = useState<Sphere[]>([]);
  const [activeSphereId, setActiveSphereId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [research, setResearch] = useState<ResearchItem[]>([]);
  const [workspaceLinks, setWorkspaceLinks] = useState<GoogleWorkspaceLink[]>([]);
  const [teamMessages, setTeamMessages] = useState<ChatMessage[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [activeUsers, setActiveUsers] = useState<Presence[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<Document | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<{role: 'user' | 'model', text: string}[]>([]);
  const [aiInput, setAiInput] = useState('');
  const [teamChatInput, setTeamChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const teamChatEndRef = useRef<HTMLDivElement>(null);

  // Modals
  const [isSphereModalOpen, setIsSphereModalOpen] = useState(false);
  const [newSphereName, setNewSphereName] = useState('');
  const [newSphereCollaborators, setNewSphereCollaborators] = useState('');
  const [isResearchModalOpen, setIsResearchModalOpen] = useState(false);
  const [newResearch, setNewResearch] = useState({ title: '', snippet: '', url: '' });
  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
  const [newWorkspaceLink, setNewWorkspaceLink] = useState({ title: '', url: '', type: 'doc' as 'doc' | 'sheet' | 'slide' });
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', priority: 'medium' as 'low' | 'medium' | 'high', assignedTo: '', dueDate: '' });
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [newExam, setNewExam] = useState({ title: '', date: '', sphereId: '' });
  const [errorModal, setErrorModal] = useState<{ title: string, message: string } | null>(null);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      setLoading(false);
      if (user) {
        // Sync user profile
        const userRef = doc(db, 'users', user.uid);
        try {
          await setDoc(userRef, {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoURL: user.photoURL,
            createdAt: new Date().toISOString()
          }, { merge: true });
          
          // Test connection
          await getDocFromServer(doc(db, 'test', 'connection')).catch(() => {});
        } catch (e) {
          handleFirestoreError(e, OperationType.WRITE, 'users');
        }
      }
    });
    return unsubscribe;
  }, []);

  // Data Listeners
  useEffect(() => {
    if (!user) return;

    const ownedSpheresQuery = query(collection(db, 'spheres'), where('ownerId', '==', user.uid), orderBy('createdAt', 'desc'));
    const sharedSpheresQuery = query(collection(db, 'spheres'), where('collaborators', 'array-contains', user.email), orderBy('createdAt', 'desc'));

    const unsubOwned = onSnapshot(ownedSpheresQuery, (snapshot) => {
      const s = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Sphere));
      setSpheres(prev => {
        const others = prev.filter(p => p.ownerId !== user.uid);
        const combined = [...s, ...others].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        // Deduplicate
        const unique = combined.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
        if (unique.length > 0 && !activeSphereId) setActiveSphereId(unique[0].id);
        return unique;
      });
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'spheres/owned'));

    const unsubShared = onSnapshot(sharedSpheresQuery, (snapshot) => {
      const s = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Sphere));
      setSpheres(prev => {
        const owned = prev.filter(p => p.ownerId === user.uid);
        const combined = [...owned, ...s].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        // Deduplicate
        const unique = combined.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
        if (unique.length > 0 && !activeSphereId) setActiveSphereId(unique[0].id);
        return unique;
      });
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'spheres/shared'));

    return () => {
      unsubOwned();
      unsubShared();
    };
  }, [user]);

  // Presence Heartbeat
  useEffect(() => {
    if (!user || !activeSphereId) return;

    const updatePresence = async () => {
      const presenceId = `${user.uid}_${activeSphereId}`;
      const presenceRef = doc(db, 'presence', presenceId);
      try {
        await setDoc(presenceRef, {
          userId: user.uid,
          sphereId: activeSphereId,
          displayName: user.displayName || 'Anonymous',
          photoURL: user.photoURL || '',
          lastActive: new Date().toISOString()
        }, { merge: true });
      } catch (e) {
        console.error("Presence update failed", e);
      }
    };

    updatePresence();
    const interval = setInterval(updatePresence, 60000); // Every minute

    // Listen to active users in this sphere
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const presenceQuery = query(
      collection(db, 'presence'),
      where('sphereId', '==', activeSphereId),
      where('lastActive', '>', fiveMinutesAgo)
    );

    const unsubPresence = onSnapshot(presenceQuery, (snapshot) => {
      const users = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Presence));
      setActiveUsers(users);
    });

    return () => {
      clearInterval(interval);
      unsubPresence();
    };
  }, [user, activeSphereId]);

  // Unified Tasks Listener (for Calendar)
  useEffect(() => {
    if (!user || spheres.length === 0) return;

    // Fetch all tasks for all spheres the user is in
    // Since we might have many spheres, we'll listen to tasks where ownerId is user or sphereId is in current list
    // For simplicity and to avoid 'in' limits, we'll just listen to all tasks where ownerId is user
    // and also tasks where sphereId matches any of our spheres (if we have few)
    // Actually, a better way for a "Unified" view is to query by ownerId or assignedTo
    const q = query(
      collection(db, 'tasks'),
      where('ownerId', '==', user.uid)
    );

    const unsubAllTasks = onSnapshot(q, (snapshot) => {
      const t = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Task));
      setAllTasks(t);
    });

    return unsubAllTasks;
  }, [user, spheres]);

  // Exams Listener
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'exams'), where('ownerId', '==', user.uid), orderBy('date', 'asc'));
    const unsub = onSnapshot(q, (snapshot) => {
      setExams(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Exam)));
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'exams'));
    return unsub;
  }, [user]);

  const generateStudyPlan = async (examId: string) => {
    const exam = exams.find(e => e.id === examId);
    if (!exam) return;
    
    setAiLoading(true);
    try {
      const sphere = spheres.find(s => s.id === exam.sphereId);
      const sphereDocs = documents.filter(d => d.sphereId === exam.sphereId);
      const sphereResearch = research.filter(r => r.sphereId === exam.sphereId);
      
      const context = `
        Exam: ${exam.title}
        Date: ${new Date(exam.date).toLocaleDateString()}
        Sphere: ${sphere?.name}
        Documents: ${sphereDocs.map(d => d.title).join(', ')}
        Research: ${sphereResearch.map(r => r.title).join(', ')}
      `;
      
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Generate a structured study plan for the following exam. Consider the available documents and research as study materials.
        ${context}
        
        Provide a day-by-day plan leading up to the exam date. Format as Markdown.`,
      });
      
      const plan = response.text;
      await updateDoc(doc(db, 'exams', examId), { studyPlan: plan });
    } catch (e) {
      console.error("Failed to generate study plan", e);
    } finally {
      setAiLoading(false);
    }
  };

  const addExam = async () => {
    if (!user || !newExam.title || !newExam.date || !newExam.sphereId) return;
    try {
      await addDoc(collection(db, 'exams'), {
        ...newExam,
        ownerId: user.uid,
        createdAt: new Date().toISOString()
      });
      setIsExamModalOpen(false);
      setNewExam({ title: '', date: '', sphereId: '' });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'exams');
    }
  };

  const deleteExam = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'exams', id));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, 'exams');
    }
  };

  useEffect(() => {
    if (!user || !activeSphereId) {
      setDocuments([]);
      setResearch([]);
      setWorkspaceLinks([]);
      setTeamMessages([]);
      setTasks([]);
      return;
    }

    const docsQuery = query(
      collection(db, 'documents'), 
      where('sphereId', '==', activeSphereId),
      orderBy('updatedAt', 'desc')
    );
    const researchQuery = query(
      collection(db, 'research'), 
      where('sphereId', '==', activeSphereId),
      orderBy('createdAt', 'desc')
    );
    const workspaceQuery = query(
      collection(db, 'workspaceLinks'), 
      where('sphereId', '==', activeSphereId),
      orderBy('createdAt', 'desc')
    );
    const chatQuery = query(
      collection(db, 'chatMessages'),
      where('sphereId', '==', activeSphereId),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const tasksQuery = query(
      collection(db, 'tasks'),
      where('sphereId', '==', activeSphereId),
      orderBy('createdAt', 'desc')
    );

    const unsubDocs = onSnapshot(docsQuery, (snapshot) => {
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Document));
      setDocuments(docs);
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'documents'));

    const unsubResearch = onSnapshot(researchQuery, (snapshot) => {
      const res = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ResearchItem));
      setResearch(res);
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'research'));

    const unsubWorkspace = onSnapshot(workspaceQuery, (snapshot) => {
      const links = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as GoogleWorkspaceLink));
      setWorkspaceLinks(links);
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'workspaceLinks'));

    const unsubChat = onSnapshot(chatQuery, (snapshot) => {
      const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
      setTeamMessages(msgs);
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'chatMessages'));

    const unsubTasks = onSnapshot(tasksQuery, (snapshot) => {
      const t = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Task));
      setTasks(t);
    }, (e) => handleFirestoreError(e, OperationType.LIST, 'tasks'));

    return () => {
      unsubDocs();
      unsubResearch();
      unsubWorkspace();
      unsubChat();
      unsubTasks();
    };
  }, [user, activeSphereId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  useEffect(() => {
    teamChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [teamMessages]);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogout = () => signOut(auth);

  const createSphere = async () => {
    if (!user || !newSphereName.trim()) return;
    const collaborators = newSphereCollaborators
      .split(',')
      .map(e => e.trim())
      .filter(e => e && e !== user.email);

    try {
      const sphereRef = await addDoc(collection(db, 'spheres'), {
        name: newSphereName.trim(),
        description: '',
        ownerId: user.uid,
        collaborators: collaborators,
        color: ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6'][Math.floor(Math.random() * 5)],
        createdAt: new Date().toISOString()
      });
      setActiveSphereId(sphereRef.id);
      setNewSphereName('');
      setNewSphereCollaborators('');
      setIsSphereModalOpen(false);
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'spheres');
    }
  };

  const sendTeamMessage = async () => {
    if (!user || !activeSphereId || !teamChatInput.trim()) return;
    const text = teamChatInput.trim();
    setTeamChatInput('');
    try {
      await addDoc(collection(db, 'chatMessages'), {
        sphereId: activeSphereId,
        senderId: user.uid,
        senderName: user.displayName || 'Anonymous',
        senderPhoto: user.photoURL || '',
        text: text,
        createdAt: new Date().toISOString(),
        isAi: false
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'chatMessages');
    }
  };

  const summarizeTeamChat = async () => {
    if (!user || !activeSphereId || teamMessages.length === 0) return;
    setAiLoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const chatText = teamMessages.map(m => `${m.senderName}: ${m.text}`).join('\n');
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Summarize the following team conversation concisely. Identify key decisions, action items, and main topics discussed.\n\n${chatText}`,
      });

      if (response.text) {
        await addDoc(collection(db, 'chatMessages'), {
          sphereId: activeSphereId,
          senderId: 'ai',
          senderName: 'ScholarSphere AI',
          text: `**Chat Summary:**\n\n${response.text}`,
          createdAt: new Date().toISOString(),
          isAi: true
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAiLoading(false);
    }
  };

  const createDoc = async (type: DocType) => {
    if (!user) return;
    if (!activeSphereId) {
      setErrorModal({ 
        title: "No Sphere Selected", 
        message: "Please create or select a Sphere (project) before creating documents." 
      });
      return;
    }
    
    const newDoc = {
      title: `Untitled ${type.charAt(0).toUpperCase() + type.slice(1)}`,
      type,
      content: type === 'sheet' ? '[["", "", ""], ["", "", ""], ["", "", ""]]' : (type === 'slide' ? JSON.stringify([{ title: 'New Slide', content: '' }]) : ''),
      ownerId: user.uid,
      sphereId: activeSphereId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: type === 'email' ? { to: '', subject: '' } : {}
    };

    try {
      const docRef = await addDoc(collection(db, 'documents'), newDoc);
      setSelectedDoc({ id: docRef.id, ...newDoc } as Document);
      if (type === 'note') setActiveTab('notes');
      else if (type === 'doc') setActiveTab('docs');
      else if (type === 'slide') setActiveTab('slides');
      else if (type === 'sheet') setActiveTab('sheets');
      else if (type === 'email') setActiveTab('emails');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'documents');
    }
  };

  const addResearchItem = async () => {
    if (!user) return;
    if (!activeSphereId) {
      setErrorModal({ 
        title: "No Sphere Selected", 
        message: "Please create or select a Sphere (project) before adding research sources." 
      });
      return;
    }
    if (!newResearch.title || !newResearch.snippet) return;
    try {
      await addDoc(collection(db, 'research'), {
        ...newResearch,
        ownerId: user.uid,
        sphereId: activeSphereId,
        createdAt: new Date().toISOString()
      });
      setNewResearch({ title: '', snippet: '', url: '' });
      setIsResearchModalOpen(false);
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'research');
    }
  };

  const createTask = async () => {
    if (!user || !activeSphereId || !newTask.title.trim()) return;
    try {
      await addDoc(collection(db, 'tasks'), {
        ...newTask,
        status: 'todo',
        ownerId: user.uid,
        sphereId: activeSphereId,
        createdAt: new Date().toISOString()
      });
      setNewTask({ title: '', description: '', priority: 'medium', assignedTo: '', dueDate: '' });
      setIsTaskModalOpen(false);
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'tasks');
    }
  };

  const updateTaskStatus = async (taskId: string, status: 'todo' | 'in-progress' | 'done') => {
    try {
      await updateDoc(doc(db, 'tasks', taskId), { status });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `tasks/${taskId}`);
    }
  };

  const deleteTask = async (taskId: string) => {
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `tasks/${taskId}`);
    }
  };

  const addWorkspaceLink = async () => {
    if (!user) return;
    if (!activeSphereId) {
      setErrorModal({ 
        title: "No Sphere Selected", 
        message: "Please create or select a Sphere (project) before adding workspace links." 
      });
      return;
    }
    if (!newWorkspaceLink.title || !newWorkspaceLink.url) return;
    try {
      await addDoc(collection(db, 'workspaceLinks'), {
        ...newWorkspaceLink,
        ownerId: user.uid,
        sphereId: activeSphereId,
        createdAt: new Date().toISOString()
      });
      setNewWorkspaceLink({ title: '', url: '', type: 'doc' });
      setIsWorkspaceModalOpen(false);
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'workspaceLinks');
    }
  };

  const deleteWorkspaceLink = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'workspaceLinks', id));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `workspaceLinks/${id}`);
    }
  };

  const deleteResearchItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'research', id));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `research/${id}`);
    }
  };

  const updateDocument = async (id: string, updates: Partial<Document>) => {
    try {
      await updateDoc(doc(db, 'documents', id), {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `documents/${id}`);
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'documents', id));
      if (selectedDoc?.id === id) setSelectedDoc(null);
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `documents/${id}`);
    }
  };

  const askAI = async () => {
    if (!aiInput.trim() || !user) return;
    
    const userMsg = aiInput;
    setAiInput('');
    setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]);
    setAiLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      
      // Context building
      const contextDocs = documents.map(d => `[${d.type.toUpperCase()}: ${d.title}]\n${d.content}`).join('\n\n');
      const contextResearch = research.map(r => `[RESEARCH: ${r.title}]\n${r.snippet}`).join('\n\n');
      
      const systemPrompt = `You are ScholarSphere AI, the ultimate student assistant. 
      You have access to the student's documents and research.
      Use the following context to answer questions. If the information isn't in the context, use your general knowledge but mention it's not in their notes.
      
      STUDENT CONTEXT:
      ${contextDocs}
      ${contextResearch}
      
      Be concise, helpful, and academic. Use markdown for formatting.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [...chatHistory.map(h => ({ role: h.role, parts: [{ text: h.text }] })), { role: 'user', parts: [{ text: userMsg }] }],
        config: {
          systemInstruction: systemPrompt
        }
      });

      const aiText = response.text || "I'm sorry, I couldn't process that.";
      setChatHistory(prev => [...prev, { role: 'model', text: aiText }]);
    } catch (e) {
      console.error(e);
      setChatHistory(prev => [...prev, { role: 'model', text: "Error: Could not connect to AI service." }]);
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full text-center space-y-8"
        >
          <div className="inline-flex p-4 bg-indigo-600 rounded-3xl shadow-xl shadow-indigo-200">
            <BookOpen className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-bold tracking-tight text-slate-900">ScholarSphere</h1>
            <p className="text-slate-500 text-lg">The ultimate workspace for the modern student.</p>
          </div>
          <button
            onClick={handleLogin}
            className="w-full flex items-center justify-center px-6 py-4 bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 text-slate-700 font-semibold"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5 mr-3" alt="Google" />
            Sign in with Google
          </button>
          <p className="text-xs text-slate-400">
            Securely manage your documents, research, and AI assistant in one place.
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden font-sans">
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ width: sidebarCollapsed ? 80 : 260 }}
        className="bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-20"
      >
        <div className="p-6 flex items-center justify-between">
          {!sidebarCollapsed && (
            <div className="flex items-center space-x-2">
              <div className="p-1.5 bg-indigo-600 rounded-lg">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-xl text-slate-900 dark:text-slate-100">ScholarSphere</span>
            </div>
          )}
          <button 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md text-slate-400"
          >
            {sidebarCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        {/* Sphere Selector */}
        {!sidebarCollapsed && (
          <div className="px-4 py-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2 px-2">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Spheres</span>
              <button onClick={() => setIsSphereModalOpen(true)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-indigo-600 transition-colors">
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
              {spheres.map(sphere => (
                <button
                  key={sphere.id}
                  onClick={() => setActiveSphereId(sphere.id)}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all",
                    activeSphereId === sphere.id 
                      ? "bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 font-medium" 
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  )}
                >
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: sphere.color }} />
                  <span className="truncate">{sphere.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <nav className="flex-1 px-4 py-4 space-y-2 overflow-y-auto">
          <SidebarItem 
            icon={LayoutDashboard} 
            label="Dashboard" 
            active={activeTab === 'dashboard'} 
            onClick={() => { setActiveTab('dashboard'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <div className="pt-4 pb-2">
            {!sidebarCollapsed && <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Workspace</span>}
          </div>
          <SidebarItem 
            icon={FileText} 
            label="Documents" 
            active={activeTab === 'docs'} 
            onClick={() => { setActiveTab('docs'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Presentation} 
            label="Slideshows" 
            active={activeTab === 'slides'} 
            onClick={() => { setActiveTab('slides'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Table2} 
            label="Spreadsheets" 
            active={activeTab === 'sheets'} 
            onClick={() => { setActiveTab('sheets'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={StickyNote} 
            label="Notes" 
            active={activeTab === 'notes'} 
            onClick={() => { setActiveTab('notes'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Mail} 
            label="Email Drafts" 
            active={activeTab === 'emails'} 
            onClick={() => { setActiveTab('emails'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Search} 
            label="Research Vault" 
            active={activeTab === 'research'} 
            onClick={() => { setActiveTab('research'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Layout} 
            label="Google Workspace" 
            active={activeTab === 'workspace'} 
            onClick={() => { setActiveTab('workspace'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={MessageSquare} 
            label="Team Chat" 
            active={activeTab === 'chat'} 
            onClick={() => { setActiveTab('chat'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={CheckSquare} 
            label="Task Board" 
            active={activeTab === 'tasks'} 
            onClick={() => { setActiveTab('tasks'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Calendar} 
            label="Unified Calendar" 
            active={activeTab === 'calendar'} 
            onClick={() => { setActiveTab('calendar'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
          <SidebarItem 
            icon={Clock} 
            label="Study Planner" 
            active={activeTab === 'exams'} 
            onClick={() => { setActiveTab('exams'); setSelectedDoc(null); }} 
            collapsed={sidebarCollapsed}
          />
        </nav>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800">
          <div className={cn("flex items-center", sidebarCollapsed ? "justify-center" : "space-x-3")}>
            <img src={user.photoURL || ''} className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700" alt="Avatar" />
            {!sidebarCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{user.displayName}</p>
                <button onClick={handleLogout} className="text-xs text-slate-500 dark:text-slate-400 hover:text-red-500 flex items-center">
                  <LogOut className="w-3 h-3 mr-1" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Header */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-8 z-10">
          <div className="flex items-center space-x-4">
            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 capitalize">
              {selectedDoc ? selectedDoc.title : activeTab}
            </h2>
            {selectedDoc && (
              <span className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-medium rounded-full uppercase">
                {selectedDoc.type}
              </span>
            )}
          </div>
          <div className="flex items-center space-x-3">
            {activeUsers.length > 0 && (
              <div className="flex items-center -space-x-2 mr-4">
                {activeUsers.map(u => (
                  <img 
                    key={u.id} 
                    src={u.photoURL} 
                    className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-900 shadow-sm" 
                    title={`${u.displayName} is active`}
                    alt={u.displayName}
                  />
                ))}
                <div className="w-2 h-2 bg-green-500 rounded-full border border-white dark:border-slate-900 z-10 -ml-1 mt-5" />
              </div>
            )}
            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button 
              onClick={() => setAiSidebarOpen(!aiSidebarOpen)}
              className={cn(
                "flex items-center px-4 py-2 rounded-full text-sm font-medium transition-all duration-200",
                aiSidebarOpen 
                  ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-none" 
                  : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-indigo-300 dark:hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400"
              )}
            >
              <Sparkles className="w-4 h-4 mr-2" />
              AI Assistant
            </button>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-8">
          <AnimatePresence mode="wait">
            {selectedDoc ? (
              <motion.div
                key="editor"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-4xl mx-auto h-full flex flex-col"
              >
                <div className="flex items-center justify-between mb-6">
                  <button 
                    onClick={() => setSelectedDoc(null)}
                    className="text-slate-400 hover:text-slate-600 flex items-center text-sm"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" /> Back to list
                  </button>
                  <div className="flex items-center space-x-2">
                    <button 
                      onClick={() => deleteDocument(selectedDoc.id)}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                
                <input 
                  type="text"
                  value={selectedDoc.title}
                  onChange={(e) => {
                    const newTitle = e.target.value;
                    setSelectedDoc({ ...selectedDoc, title: newTitle });
                    updateDocument(selectedDoc.id, { title: newTitle });
                  }}
                  className="text-4xl font-bold text-slate-900 bg-transparent border-none focus:ring-0 w-full mb-8 placeholder-slate-300"
                  placeholder="Document Title"
                />

                <div className="flex-1 bg-transparent min-h-0">
                  {selectedDoc.type === 'sheet' ? (
                    <SheetEditor content={selectedDoc.content} onChange={(val) => {
                      setSelectedDoc({ ...selectedDoc, content: val });
                      updateDocument(selectedDoc.id, { content: val });
                    }} />
                  ) : selectedDoc.type === 'slide' ? (
                    <SlideEditor content={selectedDoc.content} onChange={(val) => {
                      setSelectedDoc({ ...selectedDoc, content: val });
                      updateDocument(selectedDoc.id, { content: val });
                    }} />
                  ) : selectedDoc.type === 'email' ? (
                    <EmailEditor doc={selectedDoc} onUpdate={(updates) => {
                      setSelectedDoc({ ...selectedDoc, ...updates });
                      updateDocument(selectedDoc.id, updates);
                    }} />
                  ) : (
                    <RichTextEditor content={selectedDoc.content} onChange={(val) => {
                      setSelectedDoc({ ...selectedDoc, content: val });
                      updateDocument(selectedDoc.id, { content: val });
                    }} />
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="max-w-6xl mx-auto"
              >
                {activeTab === 'dashboard' && (
                  <div className="space-y-8">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Welcome back, {user.displayName?.split(' ')[0]}!</h2>
                        <p className="text-slate-500 dark:text-slate-400 mt-1">Here's what's happening in your spheres.</p>
                      </div>
                      <div className="flex gap-3">
                        <button onClick={() => setIsSphereModalOpen(true)} className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center text-slate-700 dark:text-slate-200">
                          <Plus className="w-4 h-4 mr-2" /> New Sphere
                        </button>
                        <button onClick={() => createDoc('doc')} className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 shadow-lg shadow-indigo-100 dark:shadow-none transition-all flex items-center">
                          <Plus className="w-4 h-4 mr-2" /> New Document
                        </button>
                      </div>
                    </div>

                    {/* Spheres Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {spheres.map(sphere => (
                        <button 
                          key={sphere.id}
                          onClick={() => setActiveSphereId(sphere.id)}
                          className={cn(
                            "p-6 rounded-2xl border transition-all text-left group relative overflow-hidden",
                            activeSphereId === sphere.id 
                              ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-900/20" 
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500"
                          )}
                        >
                          <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110" style={{ backgroundColor: sphere.color + '20', color: sphere.color }}>
                            <GraduationCap className="w-6 h-6" />
                          </div>
                          <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-1">{sphere.name}</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{sphere.description || 'No description provided.'}</p>
                          {activeSphereId === sphere.id && (
                            <div className="absolute top-4 right-4 w-2 h-2 bg-indigo-600 rounded-full" />
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                      <div className="lg:col-span-2 space-y-6">
                        <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 flex items-center">
                          <Clock className="w-5 h-5 mr-2 text-indigo-600 dark:text-indigo-400" /> Recent Activity
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {documents.slice(0, 4).map(doc => (
                            <DocumentCard key={doc.id} doc={doc} onClick={() => {
                              setSelectedDoc(doc);
                              if (doc.type === 'note') setActiveTab('notes');
                              else if (doc.type === 'doc') setActiveTab('docs');
                              else if (doc.type === 'slide') setActiveTab('slides');
                              else if (doc.type === 'sheet') setActiveTab('sheets');
                              else if (doc.type === 'email') setActiveTab('emails');
                            }} />
                          ))}
                        </div>
                      </div>
                      <div className="space-y-6">
                        <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 flex items-center">
                          <Search className="w-5 h-5 mr-2 text-indigo-600 dark:text-indigo-400" /> Latest Research
                        </h3>
                        <div className="space-y-4">
                          {research.slice(0, 3).map(item => (
                            <Card key={item.id} className="p-4 hover:border-indigo-200 dark:hover:border-indigo-500 transition-colors">
                              <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm mb-1">{item.title}</h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-2">{item.snippet}</p>
                              {item.url && (
                                <a href={item.url} target="_blank" rel="noreferrer" className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline flex items-center">
                                  <LinkIcon className="w-3 h-3 mr-1" /> View Source
                                </a>
                              )}
                            </Card>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {(activeTab === 'docs' || activeTab === 'slides' || activeTab === 'sheets' || activeTab === 'notes' || activeTab === 'emails') && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Your {activeTab}</h3>
                      <button 
                        onClick={() => createDoc(activeTab === 'docs' ? 'doc' : (activeTab === 'slides' ? 'slide' : (activeTab === 'sheets' ? 'sheet' : (activeTab === 'notes' ? 'note' : 'email'))))}
                        className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                      >
                        <Plus className="w-4 h-4 mr-2" /> New {activeTab.slice(0, -1)}
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {documents
                        .filter(d => {
                          if (activeTab === 'docs') return d.type === 'doc';
                          if (activeTab === 'slides') return d.type === 'slide';
                          if (activeTab === 'sheets') return d.type === 'sheet';
                          if (activeTab === 'notes') return d.type === 'note';
                          if (activeTab === 'emails') return d.type === 'email';
                          return false;
                        })
                        .map(doc => (
                        <Card 
                          key={doc.id} 
                          className="group hover:border-indigo-300 dark:hover:border-indigo-500 transition-all cursor-pointer"
                          onClick={() => setSelectedDoc(doc)}
                        >
                          <div className="p-6 h-full flex flex-col">
                            <div className="flex items-center justify-between mb-4">
                              <div className={cn(
                                "p-2 rounded-lg",
                                doc.type === 'doc' ? "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" :
                                doc.type === 'sheet' ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" :
                                doc.type === 'slide' ? "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" : 
                                doc.type === 'email' ? "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" : "bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400"
                              )}>
                                {doc.type === 'doc' ? <FileText className="w-5 h-5" /> :
                                 doc.type === 'sheet' ? <Table2 className="w-5 h-5" /> :
                                 doc.type === 'slide' ? <Presentation className="w-5 h-5" /> : 
                                 doc.type === 'email' ? <Mail className="w-5 h-5" /> : <StickyNote className="w-5 h-5" />}
                              </div>
                              <button 
                                onClick={(e) => { e.stopPropagation(); deleteDocument(doc.id); }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 rounded-md transition-all"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-2 truncate">{doc.title}</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-3 mb-6 flex-1">
                              {doc.type === 'sheet' ? "Spreadsheet data..." : (doc.content || "No content yet...")}
                            </p>
                            <button 
                              onClick={() => setSelectedDoc(doc)}
                              className="w-full py-2 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-medium rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                            >
                              Open
                            </button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'research' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Research Vault</h3>
                      <button 
                        onClick={() => setIsResearchModalOpen(true)}
                        className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                      >
                        <Plus className="w-4 h-4 mr-2" /> Add Source
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {research.map(res => (
                        <Card key={res.id} className="p-6">
                          <div className="flex items-center justify-between mb-3">
                            <h4 className="font-bold text-slate-900 dark:text-slate-100">{res.title}</h4>
                            <button onClick={() => deleteResearchItem(res.id)} className="text-slate-400 hover:text-red-500 transition-colors">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">{res.snippet}</p>
                          {res.url && (
                            <a href={res.url} target="_blank" rel="noreferrer" className="inline-flex items-center text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                              <ExternalLink className="w-3 h-3 mr-1" /> {res.url}
                            </a>
                          )}
                        </Card>
                      ))}
                    </div>
                    {research.length === 0 && (
                      <div className="col-span-full text-center py-20 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                        <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Search className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                        </div>
                        <h4 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Research Vault is Empty</h4>
                        <p className="text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1 mb-6">Store snippets, links, and key information from your research here.</p>
                        <button 
                          onClick={() => setIsResearchModalOpen(true)}
                          className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                        >
                          <Plus className="w-4 h-4 mr-2" /> Add First Source
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'workspace' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400">
                          <Layout className="w-6 h-6" />
                        </div>
                        <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Google Workspace</h3>
                      </div>
                      <button 
                        onClick={() => setIsWorkspaceModalOpen(true)}
                        className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                      >
                        <Plus className="w-4 h-4 mr-2" /> Add Link
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {workspaceLinks.map(link => (
                        <Card key={link.id} className="p-6 group hover:border-indigo-300 dark:hover:border-indigo-500 transition-all">
                          <div className="flex items-center justify-between mb-4">
                            <div className={cn(
                              "p-2 rounded-lg",
                              link.type === 'doc' ? "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" :
                              link.type === 'sheet' ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
                            )}>
                              {link.type === 'doc' ? <FileText className="w-5 h-5" /> :
                               link.type === 'sheet' ? <Table2 className="w-5 h-5" /> : <Presentation className="w-5 h-5" />}
                            </div>
                            <button 
                              onClick={() => deleteWorkspaceLink(link.id)}
                              className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 rounded-md transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-2 truncate">{link.title}</h4>
                          <a 
                            href={link.url} 
                            target="_blank" 
                            rel="noreferrer"
                            className="w-full py-2 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center justify-center"
                          >
                            <ExternalLink className="w-4 h-4 mr-2" /> Open in Google
                          </a>
                        </Card>
                      ))}
                    </div>
                    {workspaceLinks.length === 0 && (
                      <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                        <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                          <LinkIcon className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                        </div>
                        <h4 className="text-lg font-semibold text-slate-900 dark:text-slate-100">No Workspace Links</h4>
                        <p className="text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1 mb-6">Add links to your Google Docs, Sheets, or Slides for quick access within this sphere.</p>
                        <button 
                          onClick={() => setIsWorkspaceModalOpen(true)}
                          className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                        >
                          <Plus className="w-4 h-4 mr-2" /> Add Your First Link
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'chat' && (
                  <div className="h-[calc(100vh-12rem)] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400">
                          <MessageSquare className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 dark:text-slate-100">Team Chat</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Collaborate with your sphere teammates</p>
                        </div>
                      </div>
                      <button 
                        onClick={summarizeTeamChat}
                        disabled={aiLoading || teamMessages.length === 0}
                        className="flex items-center px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 rounded-lg text-xs font-medium hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 dark:hover:border-indigo-500 transition-all disabled:opacity-50"
                      >
                        {aiLoading ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <Sparkles className="w-3 h-3 mr-2 text-indigo-500 dark:text-indigo-400" />}
                        Summarize Chat
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
                      {teamMessages.map((msg) => (
                        <div key={msg.id} className={cn(
                          "flex gap-3",
                          msg.senderId === user?.uid ? "flex-row-reverse" : "flex-row"
                        )}>
                          {msg.isAi ? (
                            <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center flex-shrink-0">
                              <Sparkles className="w-4 h-4 text-white" />
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center flex-shrink-0 overflow-hidden">
                              {msg.senderPhoto ? (
                                <img src={msg.senderPhoto} alt={msg.senderName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <UserIcon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                              )}
                            </div>
                          )}
                          <div className={cn(
                            "max-w-[70%] space-y-1",
                            msg.senderId === user?.uid ? "items-end" : "items-start"
                          )}>
                            <div className="flex items-center gap-2 px-1">
                              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{msg.senderName}</span>
                              <span className="text-[10px] text-slate-300 dark:text-slate-600">{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <div className={cn(
                              "p-3 rounded-2xl text-sm leading-relaxed",
                              msg.senderId === user?.uid 
                                ? "bg-indigo-600 text-white rounded-tr-none shadow-sm" 
                                : msg.isAi 
                                  ? "bg-indigo-50 dark:bg-indigo-900/30 text-slate-800 dark:text-slate-200 border border-indigo-100 dark:border-indigo-800 rounded-tl-none"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-none"
                            )}>
                              {msg.isAi ? (
                                <div className="prose prose-sm dark:prose-invert prose-indigo max-w-none">
                                  <ReactMarkdown>{msg.text}</ReactMarkdown>
                                </div>
                              ) : (
                                msg.text
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                      <div ref={teamChatEndRef} />
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
                      <div className="relative">
                        <input 
                          type="text"
                          value={teamChatInput}
                          onChange={(e) => setTeamChatInput(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && sendTeamMessage()}
                          placeholder="Type a message to your team..."
                          className="w-full pl-4 pr-12 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none shadow-sm text-slate-900 dark:text-slate-100"
                        />
                        <button 
                          onClick={sendTeamMessage}
                          disabled={!teamChatInput.trim()}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-md"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'tasks' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400">
                          <CheckSquare className="w-6 h-6" />
                        </div>
                        <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Task Board</h3>
                      </div>
                      <button 
                        onClick={() => setIsTaskModalOpen(true)}
                        className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                      >
                        <Plus className="w-4 h-4 mr-2" /> New Task
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      {/* Todo Column */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                          <h4 className="font-bold text-slate-500 dark:text-slate-400 uppercase text-xs tracking-wider">To Do</h4>
                          <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-bold rounded-full">
                            {tasks.filter(t => t.status === 'todo').length}
                          </span>
                        </div>
                        <div className="space-y-3 min-h-[200px]">
                          {tasks.filter(t => t.status === 'todo').map(task => (
                            <TaskCard key={task.id} task={task} onStatusChange={updateTaskStatus} onDelete={deleteTask} />
                          ))}
                        </div>
                      </div>

                      {/* In Progress Column */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                          <h4 className="font-bold text-indigo-500 dark:text-indigo-400 uppercase text-xs tracking-wider">In Progress</h4>
                          <span className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold rounded-full">
                            {tasks.filter(t => t.status === 'in-progress').length}
                          </span>
                        </div>
                        <div className="space-y-3 min-h-[200px]">
                          {tasks.filter(t => t.status === 'in-progress').map(task => (
                            <TaskCard key={task.id} task={task} onStatusChange={updateTaskStatus} onDelete={deleteTask} />
                          ))}
                        </div>
                      </div>

                      {/* Done Column */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                          <h4 className="font-bold text-emerald-500 dark:text-emerald-400 uppercase text-xs tracking-wider">Completed</h4>
                          <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold rounded-full">
                            {tasks.filter(t => t.status === 'done').length}
                          </span>
                        </div>
                        <div className="space-y-3 min-h-[200px]">
                          {tasks.filter(t => t.status === 'done').map(task => (
                            <TaskCard key={task.id} task={task} onStatusChange={updateTaskStatus} onDelete={deleteTask} />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'calendar' && (
                  <div className="space-y-6 h-full flex flex-col">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400">
                          <Calendar className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Unified Academic Calendar</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400">All your deadlines across all spheres in one place.</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 min-h-0">
                      <CalendarView tasks={allTasks} />
                    </div>
                  </div>
                )}

                {activeTab === 'exams' && (
                  <div className="space-y-8">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400">
                          <Clock className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Exam Countdown & Study Planner</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400">Stay ahead of your deadlines with AI-generated study schedules.</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => setIsExamModalOpen(true)}
                        className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                      >
                        <Plus className="w-4 h-4 mr-2" /> Add Exam
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {exams.map(exam => (
                        <ExamCard 
                          key={exam.id} 
                          exam={exam} 
                          onGenerate={generateStudyPlan} 
                          onDelete={deleteExam} 
                        />
                      ))}
                    </div>

                    {exams.length === 0 && (
                      <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                        <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                        </div>
                        <h4 className="text-lg font-semibold text-slate-900 dark:text-slate-100">No Upcoming Exams</h4>
                        <p className="text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1 mb-6">Add your exam dates to start tracking countdowns and generating study plans.</p>
                        <button 
                          onClick={() => setIsExamModalOpen(true)}
                          className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                        >
                          <Plus className="w-4 h-4 mr-2" /> Add Your First Exam
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* AI Assistant Sidebar */}
      <AnimatePresence>
        {aiSidebarOpen && (
          <motion.aside
            initial={{ x: 400 }}
            animate={{ x: 0 }}
            exit={{ x: 400 }}
            className="w-[400px] bg-white border-l border-slate-200 flex flex-col z-30 shadow-2xl"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-indigo-50/50">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-indigo-600" />
                <span className="font-bold text-slate-900">ScholarSphere AI</span>
              </div>
              <button onClick={() => setAiSidebarOpen(false)} className="p-1 hover:bg-slate-200 rounded-md">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {chatHistory.length === 0 && (
                <div className="text-center py-12 space-y-4">
                  <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto">
                    <MessageSquare className="w-8 h-8 text-indigo-600" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">How can I help you study?</p>
                    <p className="text-sm text-slate-500 px-8">I can summarize your research, help you draft documents, or answer questions based on your notes.</p>
                  </div>
                </div>
              )}
              {chatHistory.map((msg, idx) => (
                <div key={idx} className={cn(
                  "flex flex-col",
                  msg.role === 'user' ? "items-end" : "items-start"
                )}>
                  <div className={cn(
                    "max-w-[85%] p-4 rounded-2xl text-sm leading-relaxed",
                    msg.role === 'user' 
                      ? "bg-indigo-600 text-white rounded-tr-none" 
                      : "bg-slate-100 text-slate-800 rounded-tl-none"
                  )}>
                    <div className="prose prose-sm prose-indigo max-w-none">
                      <ReactMarkdown>
                        {msg.text}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              ))}
              {aiLoading && (
                <div className="flex items-start space-x-2">
                  <div className="bg-slate-100 p-4 rounded-2xl rounded-tl-none">
                    <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="p-6 border-t border-slate-100">
              <div className="relative">
                <textarea
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      askAI();
                    }
                  }}
                  placeholder="Ask about your research..."
                  className="w-full p-4 pr-12 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none text-sm"
                  rows={2}
                />
                <button 
                  onClick={askAI}
                  disabled={!aiInput.trim() || aiLoading}
                  className="absolute right-3 bottom-3 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-3 text-center">
                AI can make mistakes. Verify important information.
              </p>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Modals */}
      <Modal 
        isOpen={isSphereModalOpen} 
        onClose={() => setIsSphereModalOpen(false)} 
        title="Create New Sphere"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Sphere Name</label>
            <input 
              type="text"
              value={newSphereName}
              onChange={(e) => setNewSphereName(e.target.value)}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="e.g. History 101, Biology Research"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Collaborators (Emails, comma separated)</label>
            <input 
              type="text"
              value={newSphereCollaborators}
              onChange={(e) => setNewSphereCollaborators(e.target.value)}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="teammate@example.com, friend@example.com"
            />
          </div>
          <button 
            onClick={createSphere}
            disabled={!newSphereName.trim()}
            className="w-full py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            Create Sphere
          </button>
        </div>
      </Modal>

      <Modal 
        isOpen={isResearchModalOpen} 
        onClose={() => setIsResearchModalOpen(false)} 
        title="Add Research Source"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input 
              type="text"
              value={newResearch.title}
              onChange={(e) => setNewResearch({ ...newResearch, title: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="Source Title"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Snippet / Content</label>
            <textarea 
              value={newResearch.snippet}
              onChange={(e) => setNewResearch({ ...newResearch, snippet: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none h-32 resize-none"
              placeholder="Key information or snippet..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">URL (Optional)</label>
            <input 
              type="text"
              value={newResearch.url}
              onChange={(e) => setNewResearch({ ...newResearch, url: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="https://..."
            />
          </div>
          <button 
            onClick={addResearchItem}
            disabled={!newResearch.title || !newResearch.snippet}
            className="w-full py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            Add to Vault
          </button>
        </div>
      </Modal>

      <Modal 
        isOpen={isWorkspaceModalOpen} 
        onClose={() => setIsWorkspaceModalOpen(false)} 
        title="Add Google Workspace Link"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input 
              type="text"
              value={newWorkspaceLink.title}
              onChange={(e) => setNewWorkspaceLink({ ...newWorkspaceLink, title: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="e.g. Project Proposal, Q1 Budget"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Google Link (URL)</label>
            <input 
              type="text"
              value={newWorkspaceLink.url}
              onChange={(e) => setNewWorkspaceLink({ ...newWorkspaceLink, url: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="https://docs.google.com/..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
            <div className="grid grid-cols-3 gap-2">
              {(['doc', 'sheet', 'slide'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setNewWorkspaceLink({ ...newWorkspaceLink, type: t })}
                  className={cn(
                    "py-2 px-3 rounded-lg border text-xs font-medium transition-all",
                    newWorkspaceLink.type === t 
                      ? "border-indigo-600 bg-indigo-50 text-indigo-600" 
                      : "border-slate-200 text-slate-500 hover:bg-slate-50"
                  )}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <button 
            onClick={addWorkspaceLink}
            disabled={!newWorkspaceLink.title || !newWorkspaceLink.url}
            className="w-full py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            Add Link
          </button>
        </div>
      </Modal>

      <Modal 
        isOpen={isTaskModalOpen} 
        onClose={() => setIsTaskModalOpen(false)} 
        title="Create New Task"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Task Title</label>
            <input 
              type="text"
              value={newTask.title}
              onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="e.g. Finish literature review"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description (Optional)</label>
            <textarea 
              value={newTask.description}
              onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none h-24 resize-none"
              placeholder="Add more details..."
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
              <select 
                value={newTask.priority}
                onChange={(e) => setNewTask({ ...newTask, priority: e.target.value as any })}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Due Date (Optional)</label>
              <input 
                type="date"
                value={newTask.dueDate}
                onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Assigned To (Email)</label>
            <input 
              type="email"
              value={newTask.assignedTo}
              onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="teammate@example.com"
            />
          </div>
          <button 
            onClick={createTask}
            disabled={!newTask.title.trim()}
            className="w-full py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            Create Task
          </button>
        </div>
      </Modal>

      <Modal 
        isOpen={isExamModalOpen} 
        onClose={() => setIsExamModalOpen(false)} 
        title="Add Upcoming Exam"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Exam Title</label>
            <input 
              type="text"
              value={newExam.title}
              onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              placeholder="e.g. Midterm: Intro to Psychology"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Exam Date & Time</label>
            <input 
              type="datetime-local"
              value={newExam.date}
              onChange={(e) => setNewExam({ ...newExam, date: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Related Sphere</label>
            <select 
              value={newExam.sphereId}
              onChange={(e) => setNewExam({ ...newExam, sphereId: e.target.value })}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value="">Select a Sphere</option>
              {spheres.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <button 
            onClick={addExam}
            disabled={!newExam.title || !newExam.date || !newExam.sphereId}
            className="w-full py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            Add Exam
          </button>
        </div>
      </Modal>

      <Modal 
        isOpen={!!errorModal} 
        onClose={() => setErrorModal(null)} 
        title={errorModal?.title || "Error"}
      >
        <div className="space-y-4">
          <p className="text-slate-600">{errorModal?.message}</p>
          <button 
            onClick={() => setErrorModal(null)}
            className="w-full py-2 bg-slate-100 text-slate-700 font-bold rounded-lg hover:bg-slate-200 transition-all"
          >
            Dismiss
          </button>
        </div>
      </Modal>
    </div>
  );
}
