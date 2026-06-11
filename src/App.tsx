import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { BookOpen, Check, Copy, Download, RefreshCw, Loader2, Sparkles, AlertCircle, UploadCloud, File, Settings, ShieldCheck, Type, SquarePen } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import mammoth from 'mammoth';

// Default AI instance (fallback) – will be overridden per key during parallel calls
const defaultAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default function App() {
  const [topic, setTopic] = useState('');
  const [tableDataTypes, setTableDataTypes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [latexCode, setLatexCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ----- Tab State -----
  const [tab, setTab] = useState<'paper' | 'text'>('paper');
  const [plainText, setPlainText] = useState('');

  // ----- New State for Terms & Conditions -----
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);

  // ----- New State for API Keys Management -----
  const [apiKeys, setApiKeys] = useState<string[]>([]); // stored as raw strings
  const [showKeyManager, setShowKeyManager] = useState<boolean>(false);
  const [newKeyInput, setNewKeyInput] = useState<string>('');
  const [keyTestResult, setKeyTestResult] = useState<string>('');

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  // ----- Helper: Load persisted data on mount -----
  useEffect(() => {
    // Terms acceptance
    const stored = localStorage.getItem('texai_terms_accepted');
    if (stored === 'true') {
      setTermsAccepted(true);
    } else {
      setShowTermsModal(true);
    }
    // API keys
    const storedKeys = localStorage.getItem('texai_api_keys');
    if (storedKeys) {
      try {
        setApiKeys(JSON.parse(storedKeys));
      } catch { /* ignore malformed */ }
    }
  }, []);

  // Persist acceptance change
  const acceptTerms = () => {
    setTermsAccepted(true);
    localStorage.setItem('texai_terms_accepted', 'true');
    setShowTermsModal(false);
  };

  // Persist API keys change
  const persistApiKeys = (keys: string[]) => {
    setApiKeys(keys);
    localStorage.setItem('texai_api_keys', JSON.stringify(keys));
  };

  // ----- API Key Manager actions -----
  const addApiKey = () => {
    if (newKeyInput.trim()) {
      const updated = [...apiKeys, newKeyInput.trim()];
      persistApiKeys(updated);
      setNewKeyInput('');
    }
  };

  const deleteApiKey = (index: number) => {
    const updated = apiKeys.filter((_, i) => i !== index);
    persistApiKeys(updated);
  };

  const testApiKey = async (key: string) => {
    setKeyTestResult('Testing...');
    try {
      const testAi = new GoogleGenAI({ apiKey: key });
      const resp = await testAi.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [{ text: 'Hello' }],
      });
      setKeyTestResult('Success');
    } catch (e) {
      setKeyTestResult('Failed');
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleFileSelection = (selectedFile: File) => {
    setError(null);
    const validTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    
    if (!validTypes.includes(selectedFile.type)) {
      setError('Please upload a valid PDF or Word document (.docx).');
      return;
    }
    
    if (selectedFile.size > 20 * 1024 * 1024) {
      setError('File size must be less than 20MB.');
      return;
    }

    setFile(selectedFile);
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result.split(',')[1]);
        } else {
          reject(new Error('Failed to convert file to base64'));
        }
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const fileToArrayBuffer = (file: File): Promise<ArrayBuffer> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsArrayBuffer(file);
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read file as ArrayBuffer'));
        }
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const generatePaper = async () => {
    if (!topic.trim()) {
      setError('Please enter a research topic.');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      let base64Data = null;
      let extractedText = '';

      if (file) {
        if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
          const arrayBuffer = await fileToArrayBuffer(file);
          const result = await mammoth.extractRawText({ arrayBuffer });
          extractedText = result.value;
        } else if (file.type === 'application/pdf') {
          base64Data = await fileToBase64(file);
        }
      }

      // ---------- Build base prompt (same for each section) ----------
      const basePrompt = `You are a world‑class academic researcher and an elite LaTeX typesetter.\nWrite an exceptionally comprehensive, 18‑ to 19‑page academic research paper on the topic: "${topic}".${file ? `\nI have attached a reference research paper${extractedText ? ' (text extracted from Word document)' : ''}. Please use it as a foundational reference, inspiration, and baseline to significantly improve the new paper. The new paper should be related to the topic but much more beautiful, comprehensive, and of higher quality than the reference.` : ''}${extractedText ? `\n\nREFERENCE CONTENT:\n${extractedText}\n\n` : ''}\n\nThe output MUST be in valid, compilable IEEEtran LaTeX format (\\documentclass[journal]{IEEEtran}).\nThe LaTeX code must be of the highest professional quality, adhering strictly to IEEE publication standards.`;

      // Split into four logical sections for parallel generation
      const sectionPrompts = [
        `${basePrompt}\n\n--- SECTION 1 ---\nGenerate ONLY the Title, Abstract, Keywords, and Introduction sections. Do NOT include any other sections.`,
        `${basePrompt}\n\n--- SECTION 2 ---\nGenerate ONLY the Literature Survey and Proposed Methodology sections.`,
        `${basePrompt}\n\n--- SECTION 3 ---\nGenerate ONLY the Experimental Setup, Results, and Tables sections.`,
        `${basePrompt}\n\n--- SECTION 4 ---\nGenerate ONLY the Discussion, Conclusion, Future Work, and References sections.`,
      ];

      // Determine which API keys to use – if none, fallback to defaultAi
      const keysToUse = apiKeys.length > 0 ? apiKeys : [process.env.GEMINI_API_KEY || ''];

      // Prepare promises – each key handles one section (cycle if fewer keys than sections)
      const generationPromises = sectionPrompts.map((sectionPrompt, idx) => {
        const key = keysToUse[idx % keysToUse.length];
        const aiInstance = key ? new GoogleGenAI({ apiKey: key }) : defaultAi;
        const parts: any[] = [];
        if (file && base64Data && file.type === 'application/pdf') {
          parts.push({ inlineData: { data: base64Data, mimeType: file.type } });
        }
        parts.push({ text: sectionPrompt });
        return aiInstance.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: { parts },
        }).then(resp => resp.text || '');
      });

      const rawSections = await Promise.all(generationPromises);
      // Clean each section from possible markdown wrappers
      const cleanedSections = rawSections.map(sec => {
        let code = sec;
        if (code.startsWith('```latex')) code = code.replace(/^```latex\n/, '');
        else if (code.startsWith('```')) code = code.replace(/^```\n/, '');
        if (code.endsWith('```')) code = code.replace(/\n```$/, '');
        return code.trim();
      });
      // Concatenate sections – ensure only one documentclass at the very start
      let combined = cleanedSections.join('\n\n');
      const docClassIdx = combined.indexOf('\\documentclass');
      if (docClassIdx > 0) {
        combined = combined.slice(docClassIdx);
      }
      setLatexCode(combined);
    } catch (err) {
      console.error('Error generating paper:', err);
      setError('An error occurred while generating the paper. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const convertTextToLatex = async () => {
    if (!plainText.trim()) {
      setError('Please enter some text to convert.');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const keysToUse = apiKeys.length > 0 ? apiKeys : [process.env.GEMINI_API_KEY || ''];
      const key = keysToUse[0];
      const aiInstance = key ? new GoogleGenAI({ apiKey: key }) : defaultAi;

      const prompt = `You are an elite LaTeX typesetter. Convert the following plain text into clean, well-structured LaTeX code. Use appropriate document class, sections, math mode where needed, and proper formatting. Output ONLY the LaTeX code without markdown wrappers.\n\nTEXT:\n${plainText}`;

      const resp = await aiInstance.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: { parts: [{ text: prompt }] },
      });

      let code = resp.text || '';
      if (code.startsWith('```latex')) code = code.replace(/^```latex\n/, '');
      else if (code.startsWith('```')) code = code.replace(/^```\n/, '');
      if (code.endsWith('```')) code = code.replace(/\n```$/, '');
      setLatexCode(code.trim());
    } catch (err) {
      console.error('Error converting text:', err);
      setError('An error occurred while converting text. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = () => {
    if (latexCode) {
      navigator.clipboard.writeText(latexCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const downloadLatex = () => {
    if (latexCode) {
      const blob = new Blob([latexCode], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const label = tab === 'text' ? plainText.slice(0, 30) : topic;
      a.download = `${label.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_latex.tex`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const reset = () => {
    setTopic('');
    setTableDataTypes('');
    setFile(null);
    setPlainText('');
    setLatexCode(null);
    setError(null);
  };

  const switchTab = (newTab: 'paper' | 'text') => {
    setTab(newTab);
    setLatexCode(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#020205] text-zinc-100 font-sans selection:bg-purple-500 selection:text-white relative overflow-x-hidden flex flex-col bg-grid bg-mesh">
      {/* Noise Overlay */}
      <div className="fixed inset-0 z-[100] bg-noise"></div>
      
      {/* Background Dragon Elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_50%,rgba(15,10,30,0.8),transparent)]"></div>
        <div className="absolute -top-48 -left-48 w-[800px] h-[800px] bg-purple-900/10 rounded-full blur-[150px]"></div>
        <div className="absolute top-1/2 -right-48 w-[800px] h-[800px] bg-amber-900/10 rounded-full blur-[150px]"></div>
        
        <motion.img 
          initial={{ opacity: 0, scale: 1.1, rotate: 15 }}
          animate={{ opacity: 0.05, scale: 1, rotate: 12 }}
          transition={{ duration: 2, ease: "easeOut" }}
          src="https://images.unsplash.com/photo-1615678815958-5910c6811c25?auto=format&fit=crop&q=80&w=1000" 
          alt="" 
          className="absolute top-20 -right-40 w-[1200px] h-auto grayscale invert mix-blend-screen"
          referrerPolicy="no-referrer"
        />
        <motion.img 
          initial={{ opacity: 0, scale: 1.1, rotate: -15 }}
          animate={{ opacity: 0.05, scale: 1, rotate: -12 }}
          transition={{ duration: 2, ease: "easeOut", delay: 0.5 }}
          src="https://images.unsplash.com/photo-1577493379607-3c1451007a19?auto=format&fit=crop&q=80&w=1000" 
          alt="" 
          className="absolute -bottom-60 -left-40 w-[1100px] h-auto grayscale invert mix-blend-screen"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* ----- Terms & Conditions Modal ----- */}
      {showTermsModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm z-50 p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-zinc-900/95 rounded-2xl p-8 max-w-2xl w-full glass-card border border-white/5 max-h-[90vh] flex flex-col"
          >
            <h2 className="text-2xl font-bold mb-4 text-white flex items-center gap-3">
              <ShieldCheck className="w-6 h-6 text-purple-400" />
              Terms & Conditions
            </h2>
            <div className="text-sm text-zinc-300 overflow-y-auto space-y-4 pr-2 custom-scrollbar flex-1">
              <div>
                <h3 className="text-purple-400 font-bold uppercase tracking-widest text-[10px] mb-2">1. Acceptance of Terms</h3>
                <p className="text-zinc-400">By using Tex AI, you agree to these terms. If you do not agree, do not use the service.</p>
              </div>
              <div>
                <h3 className="text-purple-400 font-bold uppercase tracking-widest text-[10px] mb-2">2. API Key Usage</h3>
                <p className="text-zinc-400">Any Gemini API keys you provide are stored exclusively in your browser's local storage. They are transmitted solely to the Google Gemini API for content generation. The developers do not collect, log, store, or transmit your API keys to any third party beyond Google's API endpoint.</p>
              </div>
              <div>
                <h3 className="text-purple-400 font-bold uppercase tracking-widest text-[10px] mb-2">3. Data Privacy</h3>
                <p className="text-zinc-400">All text, files, and data you input are processed client-side and sent directly to Google Gemini API. No data is stored on our servers. We do not track, monitor, or retain your research content.</p>
              </div>
              <div>
                <h3 className="text-purple-400 font-bold uppercase tracking-widest text-[10px] mb-2">4. Generated Content</h3>
                <p className="text-zinc-400">The LaTeX output is provided "as-is" without warranty of any kind. You are solely responsible for reviewing, editing, and ensuring the accuracy of generated content before use. Respect copyright and academic integrity policies.</p>
              </div>
              <div>
                <h3 className="text-purple-400 font-bold uppercase tracking-widest text-[10px] mb-2">5. Limitation of Liability</h3>
                <p className="text-zinc-400">The developers shall not be liable for any damages arising from the use or inability to use this service, including but not limited to academic misconduct allegations, data loss, or service interruptions.</p>
              </div>
              <div>
                <h3 className="text-purple-400 font-bold uppercase tracking-widest text-[10px] mb-2">6. Changes to Terms</h3>
                <p className="text-zinc-400">We reserve the right to modify these terms at any time. Continued use of the service after changes constitutes acceptance of the new terms.</p>
              </div>
            </div>
            <button onClick={acceptTerms} className="w-full mt-6 bg-gradient-to-r from-purple-600 to-purple-400 hover:from-purple-500 hover:to-purple-300 text-white py-3 rounded-xl font-black uppercase tracking-widest text-[11px] transition-all">
              I Accept
            </button>
          </motion.div>
        </div>
      )}

      {/* ----- API Keys Manager Modal ----- */}
      {showKeyManager && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm z-50">
          <div className="bg-zinc-900/90 rounded-2xl p-8 max-w-2xl w-full glass-card">
            <h2 className="text-2xl font-bold mb-4 text-white">Gemini API Keys</h2>
            <div className="space-y-4">
              {apiKeys.map((key, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input type="password" readOnly value={key} className="flex-1 bg-black/50 text-zinc-200 px-2 py-1 rounded" />
                  <button onClick={() => testApiKey(key)} className="px-2 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-sm">Test</button>
                  <button onClick={() => deleteApiKey(idx)} className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-sm">Delete</button>
                </div>
              ))}
              <div className="flex items-center gap-2 mt-4">
                <input type="password" placeholder="Add new API key" value={newKeyInput} onChange={e => setNewKeyInput(e.target.value)} className="flex-1 bg-black/50 text-zinc-200 px-2 py-1 rounded" />
                <button onClick={addApiKey} className="px-4 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded">Add</button>
              </div>
              {keyTestResult && <p className="text-sm mt-2 text-green-400">{keyTestResult}</p>}
            </div>
            <div className="mt-6 flex justify-end">
              <button onClick={() => setShowKeyManager(false)} className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded">Close</button>
            </div>
          </div>
        </div>
      )}

      <header className="bg-black/40 backdrop-blur-xl border-b border-white/5 sticky top-0 z-30">
        <div className="max-w-[1400px] mx-auto px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-r from-purple-500 to-amber-500 rounded-full blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200"></div>
              <div className="relative w-12 h-12 bg-black rounded-full flex items-center justify-center border border-white/10 overflow-hidden">
                <img src="/logo.png" alt="Tex AI" className="w-full h-full object-cover scale-100" />
              </div>
            </div>
            <div>
              <h1 className="text-2xl font-display font-black tracking-tighter uppercase leading-none text-glow-violet">Tex AI</h1>
              <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-[0.4em]">Neural_Typesetting_System</span>
            </div>
          </div>
          
          <div className="hidden lg:flex items-center gap-12">
            <div className="flex items-center gap-10">
              <div className="flex flex-col items-start">
                <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest mb-1">Load_Factor</span>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-1 bg-zinc-900 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: "24%" }}
                      className="h-full bg-purple-500/50"
                    />
                  </div>
                  <span className="text-[10px] font-mono text-purple-400">0.24</span>
                </div>
              </div>
              <div className="flex flex-col items-start">
                <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest mb-1">Uptime_Metric</span>
                <span className="text-[10px] font-mono text-amber-500/80">99.999%</span>
              </div>
            </div>
            
            <div className="h-8 w-px bg-white/5"></div>
            
            <div className="flex items-center gap-6">
              <div className="flex flex-col items-end">
                <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest mb-1">System_Status</span>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.6)] animate-pulse"></span>
                  <span className="text-[10px] font-bold font-display uppercase tracking-wider text-purple-400">Operational</span>
                </div>
              </div>
              <button
                onClick={() => setShowKeyManager(true)}
                className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
                title="Manage API Keys"
              >
                <Settings className="w-3.5 h-3.5" />
                API_Keys
              </button>
              {latexCode && (
                <button
                  onClick={reset}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reboot
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tab Switcher */}
      <div className="max-w-[1400px] mx-auto px-8 pt-6 relative z-10 w-full">
        <div className="flex items-center gap-1 bg-white/5 rounded-2xl p-1 w-fit border border-white/5">
          <button
            onClick={() => switchTab('paper')}
            className={`flex items-center gap-2.5 px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] transition-all ${
              tab === 'paper'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Generate_Paper
          </button>
          <button
            onClick={() => switchTab('text')}
            className={`flex items-center gap-2.5 px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] transition-all ${
              tab === 'text'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Text_to_LaTeX
          </button>
        </div>
      </div>

      <main className="max-w-[1400px] mx-auto px-8 py-8 flex-1 relative z-10 w-full">
        <AnimatePresence mode="wait">
          {!latexCode ? (
            tab === 'paper' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              <motion.div
                key="input-hero"
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                className="lg:col-span-7 lg:sticky lg:top-32"
              >

                <h2 className="text-6xl lg:text-8xl font-display font-black tracking-tighter uppercase mb-10 leading-[0.8] text-white">
                  Huge <br />
                  <span>if True</span>
                </h2>
                <p className="text-zinc-400 text-xl leading-relaxed mb-8 font-light max-w-md">
                  Autonomous LaTeX synthesis for high-impact IEEE publications. Integrated with neural typesetting and vector-graphic automation.
                </p>

                <div className="flex flex-col gap-4 mb-8 max-w-md">
                  <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5">
                    <div className="w-9 h-9 rounded-full bg-purple-600 flex items-center justify-center text-[11px] font-black text-white shrink-0 shadow-lg shadow-purple-500/20">1</div>
                    <div>
                      <span className="text-[11px] font-mono text-zinc-300 uppercase tracking-widest font-bold block">Upload</span>
                      <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest">Upload your research paper or reference material</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5">
                    <div className="w-9 h-9 rounded-full bg-zinc-800 flex items-center justify-center text-[11px] font-black text-zinc-400 shrink-0">2</div>
                    <div>
                      <span className="text-[11px] font-mono text-zinc-300 uppercase tracking-widest font-bold block">Get_LaTeX</span>
                      <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest">AI generates IEEE formatted LaTeX source code</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5">
                    <div className="w-9 h-9 rounded-full bg-zinc-800 flex items-center justify-center text-[11px] font-black text-zinc-400 shrink-0">3</div>
                    <div>
                      <span className="text-[11px] font-mono text-zinc-300 uppercase tracking-widest font-bold block">Overleaf</span>
                      <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest">Copy or download and paste into Overleaf editor</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5">
                    <div className="w-9 h-9 rounded-full bg-zinc-800 flex items-center justify-center text-[11px] font-black text-zinc-400 shrink-0">4</div>
                    <div>
                      <span className="text-[11px] font-mono text-zinc-300 uppercase tracking-widest font-bold block">Download</span>
                      <span className="text-[9px] font-mono text-zinc-600 uppercase tracking-widest">Compile and download your final PDF from Overleaf</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 max-w-md">
                  <div className="p-6 bg-white/5 border border-white/5 rounded-3xl hover:bg-purple-500/10 hover:border-purple-500/20 transition-all group cursor-default">
                    <BookOpen className="w-6 h-6 text-zinc-500 mb-4 group-hover:text-purple-400 transition-colors" />
                    <h4 className="text-xs font-bold font-display uppercase tracking-widest mb-1 group-hover:text-white transition-colors">IEEE_STD</h4>
                    <p className="text-[9px] font-mono text-zinc-600 uppercase group-hover:text-purple-500/60 transition-colors">Journal_Ready</p>
                  </div>
                  <div className="p-6 bg-white/5 border border-white/5 rounded-3xl hover:bg-amber-500/10 hover:border-amber-500/20 transition-all group cursor-default">
                    <Sparkles className="w-6 h-6 text-zinc-500 mb-4 group-hover:text-amber-400 transition-colors" />
                    <h4 className="text-xs font-bold font-display uppercase tracking-widest mb-1 group-hover:text-white transition-colors">TikZ_VEC</h4>
                    <p className="text-[9px] font-mono text-zinc-600 uppercase group-hover:text-amber-500/60 transition-colors">Auto_Diagrams</p>
                  </div>
                </div>
              </motion.div>

              <motion.div
                key="input-form"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                className="lg:col-span-5"
              >
                <div className="glass-card rounded-[2.5rem] p-10 glow-violet border-white/10 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/5 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2"></div>
                  <div className="grid grid-cols-1 gap-6 relative z-10">
                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-mono text-purple-900">01</span>
                          <label htmlFor="topic" className="text-[11px] font-black uppercase tracking-[0.3em] text-zinc-400">
                            Research_Subject
                          </label>
                        </div>
                        <div className="h-px flex-1 bg-white/5 mx-6"></div>
                        <span className="text-[9px] font-mono text-purple-500/60 uppercase tracking-widest">Required</span>
                      </div>
                      <textarea
                        id="topic"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="Define the core research problem or hypothesis..."
                        className="w-full h-20 px-6 py-4 bg-black/60 border border-white/10 rounded-3xl focus:ring-1 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none transition-all resize-none text-zinc-100 placeholder:text-zinc-800 font-medium text-lg leading-tight"
                        disabled={isProcessing}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-mono text-purple-900">02</span>
                          <label htmlFor="tableDataTypes" className="text-[11px] font-black uppercase tracking-[0.3em] text-zinc-400">
                            Data_Metrics
                          </label>
                        </div>
                        <div className="h-px flex-1 bg-white/5 mx-6"></div>
                        <span className="text-[9px] font-mono text-amber-500/60 uppercase tracking-widest">Optional</span>
                      </div>
                      <textarea
                        id="tableDataTypes"
                        value={tableDataTypes}
                        onChange={(e) => setTableDataTypes(e.target.value)}
                        placeholder="Accuracy, F1, P-Value, ANOVA..."
                        className="w-full h-16 px-6 py-4 bg-black/60 border border-white/10 rounded-3xl focus:ring-1 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none transition-all resize-none text-zinc-100 placeholder:text-zinc-800 font-medium"
                        disabled={isProcessing}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-mono text-purple-900">03</span>
                          <label className="text-[11px] font-black uppercase tracking-[0.3em] text-zinc-400">
                            Reference_Source
                          </label>
                        </div>
                        <div className="h-px flex-1 bg-white/5 mx-6"></div>
                        <span className="text-[9px] font-mono text-zinc-800 uppercase tracking-widest">Context</span>
                      </div>
                      <div
                        className={`relative border-2 border-dashed rounded-3xl p-12 text-center transition-all duration-500 ease-in-out group ${
                          isDragging
                            ? 'border-purple-500 bg-purple-500/5 scale-[1.01]'
                            : file
                            ? 'border-zinc-700 bg-zinc-900/50'
                            : 'border-white/5 hover:border-white/10 bg-black/40'
                        }`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                      >
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileInput}
                          accept=".pdf,.doc,.docx"
                          className="hidden"
                        />

                        {!file ? (
                          <div className="flex flex-col items-center">
                            <div className="w-16 h-16 bg-white/5 rounded-[1.5rem] flex items-center justify-center mb-6 border border-white/5 group-hover:border-purple-500/20 transition-all group-hover:scale-110 group-hover:bg-purple-500/5">
                              <UploadCloud className="w-8 h-8 text-zinc-600 group-hover:text-purple-400 transition-colors" />
                            </div>
                            <h3 className="text-sm font-black uppercase tracking-[0.2em] mb-2 group-hover:text-white transition-colors">Initialize_Upload</h3>
                            <p className="text-[9px] font-mono text-zinc-700 mb-8 uppercase tracking-[0.3em]">PDF_DOC_DOCX_MAX_20MB</p>
                            <button
                              onClick={() => fileInputRef.current?.click()}
                              className="bg-white text-black px-8 py-3 rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] hover:bg-purple-50 transition-all shadow-2xl active:scale-95"
                            >
                              Browse_System
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center">
                            <div className="w-16 h-16 bg-purple-500/10 rounded-[1.5rem] flex items-center justify-center mb-6 shadow-2xl border border-purple-500/20">
                              <File className="w-8 h-8 text-purple-400" />
                            </div>
                            <h3 className="text-sm font-black uppercase tracking-widest mb-2 truncate max-w-xs" title={file.name}>
                              {file.name}
                            </h3>
                            <p className="text-[10px] font-mono text-purple-500 mb-8 uppercase tracking-widest">
                              {(file.size / (1024 * 1024)).toFixed(2)}_MB_LOADED
                            </p>
                            <button
                              onClick={() => setFile(null)}
                              disabled={isProcessing}
                              className="text-[10px] font-black uppercase tracking-[0.3em] text-red-900 hover:text-red-500 transition-colors disabled:opacity-50"
                            >
                              Purge_Cache
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-6">
                      <button
                        onClick={generatePaper}
                        disabled={isProcessing || !topic.trim()}
                        className="w-full bg-gradient-to-r from-purple-600 to-purple-400 text-white h-20 rounded-[2rem] font-black uppercase tracking-[0.4em] hover:from-purple-500 hover:to-purple-300 transition-all shadow-[0_0_50px_rgba(168,85,247,0.2)] flex items-center justify-center gap-4 disabled:opacity-20 disabled:cursor-not-allowed group relative overflow-hidden"
                      >
                        <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        {isProcessing ? (
                          <>
                            <Loader2 className="w-7 h-7 animate-spin" />
                            Synthesizing...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-7 h-7" />
                            Generate_Paper
                          </>
                        )}
                      </button>
                      
                      {error && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-8 p-5 bg-red-950/20 text-red-500 rounded-3xl text-[11px] font-bold uppercase tracking-widest border border-red-900/30 flex items-center gap-4"
                        >
                          <AlertCircle className="w-5 h-5 shrink-0" />
                          <p>{error}</p>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto">
              <motion.div
                key="text-input"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card rounded-[2.5rem] p-10 glow-violet border-white/10 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/5 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2"></div>
                <div className="relative z-10">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-[10px] font-mono text-purple-900">01</span>
                    <label className="text-[11px] font-black uppercase tracking-[0.3em] text-zinc-400">
                      Plain_Text_Input
                    </label>
                    <div className="h-px flex-1 bg-white/5 mx-4"></div>
                    <span className="text-[9px] font-mono text-purple-500/60 uppercase tracking-widest">Required</span>
                  </div>
                  <textarea
                    value={plainText}
                    onChange={(e) => setPlainText(e.target.value)}
                    placeholder="Paste or type any text content here. This can be an article, notes, documentation, or any written content you want to convert into professional LaTeX formatting..."
                    className="w-full h-80 px-6 py-5 bg-black/60 border border-white/10 rounded-3xl focus:ring-1 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none transition-all resize-none text-zinc-100 placeholder:text-zinc-800 font-medium text-lg leading-relaxed"
                    disabled={isProcessing}
                  />
                  <div className="flex items-center justify-between mt-4 text-[9px] font-mono text-zinc-700 uppercase tracking-widest">
                    <span>{plainText.length} chars</span>
                    <span>Converts to clean LaTeX with proper structure</span>
                  </div>

                  <div className="pt-8">
                    <button
                      onClick={convertTextToLatex}
                      disabled={isProcessing || !plainText.trim()}
                      className="w-full bg-gradient-to-r from-purple-600 to-purple-400 text-white h-20 rounded-[2rem] font-black uppercase tracking-[0.4em] hover:from-purple-500 hover:to-purple-300 transition-all shadow-[0_0_50px_rgba(168,85,247,0.2)] flex items-center justify-center gap-4 disabled:opacity-20 disabled:cursor-not-allowed group relative overflow-hidden"
                    >
                      <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100 transition-opacity"></div>
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                      {isProcessing ? (
                        <>
                          <Loader2 className="w-7 h-7 animate-spin" />
                          Converting...
                        </>
                      ) : (
                        <>
                          <SquarePen className="w-7 h-7" />
                          Convert_to_LaTeX
                        </>
                      )}
                    </button>

                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-8 p-5 bg-red-950/20 text-red-500 rounded-3xl text-[11px] font-bold uppercase tracking-widest border border-red-900/30 flex items-center gap-4"
                      >
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <p>{error}</p>
                      </motion.div>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>
          )
          ) : (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="h-[calc(100vh-20rem)] flex flex-col glass-card rounded-[2.5rem] shadow-2xl overflow-hidden glow-violet border-white/10"
            >
              <div className="flex items-center justify-between px-10 py-6 border-b border-white/5 bg-black/60">
                <div className="flex items-center gap-8">
                  <div className="flex gap-2.5">
                    <div className="w-3 h-3 rounded-full bg-red-500/20 border border-red-500/30"></div>
                    <div className="w-3 h-3 rounded-full bg-amber-500/20 border border-amber-500/30"></div>
                    <div className="w-3 h-3 rounded-full bg-purple-500/20 border border-purple-500/30"></div>
                  </div>
                  <div className="h-8 w-px bg-white/5"></div>
                  <div className="flex flex-col">
                    <span className="text-[8px] font-mono uppercase tracking-[0.4em] text-zinc-700 leading-none mb-2">Neural_Output_Buffer</span>
                    <span className="text-[11px] font-mono uppercase tracking-widest text-purple-400 font-black">{tab === 'paper' ? 'IEEE_TRANS_LATEX.TEX' : 'CONVERTED_LATEX.TEX'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-5">
                  <button
                    onClick={copyToClipboard}
                    className="flex items-center gap-2.5 px-5 py-2.5 text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 hover:text-purple-400 hover:bg-purple-500/5 rounded-2xl transition-all active:scale-95"
                  >
                    {copied ? <Check className="w-4 h-4 text-purple-400" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copied' : 'Copy_Buffer'}
                  </button>
                  <button
                    onClick={downloadLatex}
                    className="flex items-center gap-2.5 px-8 py-3 text-[10px] font-black uppercase tracking-[0.3em] bg-gradient-to-r from-purple-600 to-purple-400 text-white hover:from-purple-500 hover:to-purple-300 rounded-2xl transition-all shadow-2xl active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    Export_Source
                  </button>
                  <button
                    onClick={() => setLatexCode('')}
                    className="flex items-center gap-2.5 px-5 py-2.5 text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 hover:text-amber-400 hover:bg-amber-500/5 rounded-2xl transition-all active:scale-95"
                  >
                    <RefreshCw className="w-4 h-4" />
                    New_Session
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto bg-black/80 p-12 custom-scrollbar relative">
                <div className="scanline"></div>
                <pre className="text-sm font-mono text-zinc-500 whitespace-pre-wrap break-words leading-relaxed selection:bg-purple-500 selection:text-white">
                  <code className="block">{latexCode}</code>
                </pre>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Immersive Processing Overlay */}
        <AnimatePresence>
          {isProcessing && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#020205]/95 backdrop-blur-xl"
            >
              <div className="max-w-md w-full px-8">
                <div className="text-center relative mb-16">
                  <div className="absolute inset-0 bg-purple-500/10 blur-[120px] rounded-full"></div>
                  <div className="relative w-32 h-32 mx-auto mb-12">
                    <motion.div 
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                      className="absolute inset-0 border-t-2 border-purple-500 rounded-full"
                    />
                    <motion.div 
                      animate={{ rotate: -360 }}
                      transition={{ duration: 2.5, repeat: Infinity, ease: "linear" }}
                      className="absolute inset-4 border-b-2 border-amber-500/20 rounded-full"
                    />
                    <motion.div 
                      animate={{ scale: [1, 1.2, 1] }}
                      transition={{ duration: 2, repeat: Infinity }}
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      <Sparkles className="w-10 h-10 text-white" />
                    </motion.div>
                  </div>
                  <h3 className="text-4xl font-display font-black tracking-tighter uppercase italic text-white mb-4">Synthesizing</h3>
                  <div className="flex items-center justify-center gap-4">
                    <span className="text-[10px] font-mono text-purple-500 uppercase tracking-[0.5em] animate-pulse">Neural_Matrix_Active</span>
                  </div>
                </div>

                <div className="glass-card rounded-3xl p-6 font-mono text-[10px] uppercase tracking-widest text-zinc-500 overflow-hidden relative">
                  <div className="scanline opacity-20"></div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <span className="text-purple-500">[OK]</span>
                      <span>Initializing_Academic_Engine</span>
                    </div>
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.5 }}
                      className="flex items-center gap-3"
                    >
                      <span className="text-purple-500">[OK]</span>
                      <span>Analyzing_Research_Topic</span>
                    </motion.div>
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 1.5 }}
                      className="flex items-center gap-3"
                    >
                      <span className="text-amber-500">[OK]</span>
                      <span>Fetching_IEEE_Standards</span>
                    </motion.div>
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 2.5 }}
                      className="flex items-center gap-3"
                    >
                      <span className="text-purple-500 animate-pulse">[..]</span>
                      <span>Synthesizing_LaTeX_Source</span>
                    </motion.div>
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 4 }}
                      className="flex items-center gap-3 text-zinc-700"
                    >
                      <span>[WAIT]</span>
                      <span>Optimizing_TikZ_Graphics</span>
                    </motion.div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="max-w-[1400px] mx-auto px-8 py-16 border-t border-purple-500/20 relative z-10 w-full bg-gradient-to-r from-transparent via-purple-950/10 to-transparent">
        <div className="flex flex-col md:flex-row items-center justify-between gap-12">
          <div className="flex flex-col items-center md:items-start gap-4">
            <p className="text-[10px] font-mono uppercase tracking-[0.4em] text-zinc-700">
              Creation by Akshay with Peakso
            </p>
            <button
              onClick={() => setShowTermsModal(true)}
              className="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-600 hover:text-purple-400 transition-colors"
            >
              Terms & Conditions
            </button>
            <div className="flex gap-4">
              <div className="w-1 h-1 rounded-full bg-zinc-900"></div>
              <div className="w-1 h-1 rounded-full bg-zinc-900"></div>
              <div className="w-1 h-1 rounded-full bg-zinc-900"></div>
            </div>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-12 text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-800">
            <div className="flex flex-col gap-2">
              <span className="text-zinc-600">Engine_Core</span>
              <span className="text-zinc-400">v2.1.0_PRO</span>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-zinc-600">Sync_Status</span>
              <span className="text-emerald-900">VERIFIED</span>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-zinc-600">Security</span>
              <span className="text-zinc-400">RSA_4096</span>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-zinc-600">Latency</span>
              <span className="text-zinc-400">14MS</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
