import React, { useEffect, useState, useRef } from 'react';
import { Loader2, MoreHorizontal, ArrowLeft, Search, X, Download, Puzzle, Check, Copy, ExternalLink, Code } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';

declare global {
  interface Window {
    aistudio?: {
      openSelectKey?: () => Promise<boolean | void>;
    };
  }
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type UIState = 'IDLE' | 'SELECTED' | 'GENERATING' | 'DONE';

const CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+';

const ScrambleParagraph = ({ text, isSearching }: { text: string, isSearching: boolean, key?: any }) => {
  const [displayText, setDisplayText] = useState(text);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isSearching) {
      interval = setInterval(() => {
        setDisplayText(prev => {
          let scrambled = '';
          const chars = prev.length > 0 ? prev : text;
          for (let i = 0; i < chars.length; i++) {
             if (chars[i] === ' ') scrambled += ' ';
             else scrambled += CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
          }
          return scrambled;
        });
      }, 50);
    } else {
      let frame = 0;
      const step = Math.max(1, Math.floor(text.length / 20));
      interval = setInterval(() => {
        setDisplayText(() => {
          let next = '';
          for (let i = 0; i < text.length; i++) {
            if (i < frame) {
              next += text[i];
            } else {
              next += text[i] === ' ' ? ' ' : CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
            }
          }
          return next;
        });
        frame += step;
        if (frame > text.length) {
          clearInterval(interval);
          setDisplayText(text);
        }
      }, 30);
    }
    return () => clearInterval(interval);
  }, [isSearching, text]);

  return <p className="text-justify mb-8">{displayText}</p>;
};

const PixelArtLoader = () => {
  const COLS = 7;
  const ROWS = 9;
  
  const [pixels, setPixels] = useState(() => Array.from({length: ROWS * COLS}, (_, i) => ({
    r: Math.floor(i / COLS),
    c: i % COLS,
    active: false,
    color: '#000',
    char: ''
  })));

  useEffect(() => {
    const update = () => {
      setPixels(prev => prev.map(p => {
        const dx = p.c - COLS / 2;
        const dy = p.r - ROWS / 2;
        // make an irregular shape
        const isActive = Math.random() > 0.1 && (dx*dx*1.8 + dy*dy < 14);
        if (isActive) {
          const isWhite = Math.random() < 0.25 && p.c <= COLS / 2; // mostly white on the left side
          const shades = ['#4a4a4a', '#5c5c5c', '#6d6d6d', '#7e7e7e', '#8f8f8f', '#a1a1a1'];
          return {
            ...p,
            active: true,
            color: isWhite ? '#ffffff' : shades[Math.floor(Math.random() * shades.length)],
            char: isWhite ? Math.floor(Math.random() * 10).toString() : ''
          };
        } else {
          return { ...p, active: false };
        }
      }));
    };
    
    update();
    const interval = setInterval(update, 150); // flickering effect
    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex pointer-events-none"
    >
      <div 
        className="grid gap-[1px]" 
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, width: '70px', height: '90px' }}
      >
        {pixels.map((p, i) => (
          <div 
            key={i} 
            className="flex items-center justify-center text-[10px] font-mono leading-none font-bold overflow-hidden"
            style={{
              backgroundColor: p.active ? p.color : 'transparent',
              color: p.color === '#ffffff' ? '#000000' : 'transparent',
            }}
          >
            {p.char}
          </div>
        ))}
      </div>
    </motion.div>
  );
};

export default function App() {
  const [rects, setRects] = useState<Rect[]>([]);
  const [uiState, setUiState] = useState<UIState>('IDLE');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [synonyms, setSynonyms] = useState<string[] | null>(null);
  const [partOfSpeech, setPartOfSpeech] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState({ x: -1000, y: -1000 });
  const [selectedPos, setSelectedPos] = useState({ x: -1000, y: -1000 });
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [selectionText, setSelectionText] = useState('');
  const [selectionContext, setSelectionContext] = useState('');
  const [headerText, setHeaderText] = useState('');
  const [isTyping, setIsTyping] = useState(true);
  const autoTypeActive = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [articleParagraphs, setArticleParagraphs] = useState<string[]>([]);
  const [showWelcome, setShowWelcome] = useState(true);
  const [hasLinkedKey, setHasLinkedKey] = useState(false);
  const [showExtensionModal, setShowExtensionModal] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [activeCodeTab, setActiveCodeTab] = useState<'manifest' | 'content' | 'popup' | 'styles'>('manifest');
  const [copyCodeSuccess, setCopyCodeSuccess] = useState(false);

  const downloadExtensionZip = async () => {
    try {
      setDownloadingZip(true);
      const zip = new JSZip();
      const folder = zip.folder('snapsense-extension');
      
      const files = [
        { path: '/extension/manifest.json', name: 'manifest.json' },
        { path: '/extension/content.js', name: 'content.js' },
        { path: '/extension/styles.css', name: 'styles.css' },
        { path: '/extension/background.js', name: 'background.js' },
        { path: '/extension/popup.html', name: 'popup.html' },
        { path: '/extension/popup.js', name: 'popup.js' },
      ];

      for (const f of files) {
        const res = await fetch(f.path);
        const text = await res.text();
        folder?.file(f.name, text);
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(content);
      a.download = 'snapsense-chrome-extension.zip';
      a.click();
    } catch (err) {
      console.error('Failed to download zip:', err);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleEnterClick = async () => {
    if (!hasLinkedKey) {
      if (window.aistudio && window.aistudio.openSelectKey) {
        const success = await window.aistudio.openSelectKey();
        if (success !== false) {
          setHasLinkedKey(true);
          setShowWelcome(false);
        }
        return;
      } else {
        console.warn("AI Studio native context not found.");
      }
    }
    setShowWelcome(false);
  };

  const uiStateRef = useRef(uiState);
  uiStateRef.current = uiState;

  const rectsRef = useRef(rects);
  rectsRef.current = rects;

  const isMouseDownRef = useRef(isMouseDown);
  isMouseDownRef.current = isMouseDown;

  const selectionTextRef = useRef(selectionText);
  selectionTextRef.current = selectionText;

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (showWelcome) return;
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        inputRef.current?.focus();
        setHeaderText((prev) => {
          autoTypeActive.current = false;
          setIsTyping(false);
          return prev.slice(0, -1);
        });
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        inputRef.current?.focus();
        setHeaderText((prev) => {
          autoTypeActive.current = false;
          setIsTyping(false);
          return prev + e.key;
        });
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [showWelcome]);

  useEffect(() => {
    if (showWelcome) return;

    let timeout: NodeJS.Timeout;
    const textToType = 'Type something here';
    let currentIndex = 0;

    const typeNextChar = () => {
      if (!autoTypeActive.current) {
        setIsTyping(false);
        return;
      }
      if (currentIndex < textToType.length) {
        setHeaderText(textToType.substring(0, currentIndex + 1));
        currentIndex++;
        const delay = Math.random() * 120 + 30; // irregular delay
        timeout = setTimeout(typeNextChar, delay);
      } else {
        setIsTyping(false);
      }
    };

    timeout = setTimeout(typeNextChar, 500);
    return () => clearTimeout(timeout);
  }, [showWelcome]);

  useEffect(() => {
    const handleSelectionChange = () => {
      // Don't clear selection UI while generating
      if (uiStateRef.current === 'GENERATING') {
        return;
      }
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        setRects([]);
        setSelectionText('');
        if (uiStateRef.current !== 'IDLE') {
          setUiState('IDLE');
          setImageUrl(null);
          setExplanation(null);
        }
        return;
      }

      const range = selection.getRangeAt(0);
      const domRects = Array.from(range.getClientRects());
      setRects(domRects.map((r) => ({
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      })));
      setSelectionText(selection.toString());
      setSelectionContext(selection.anchorNode?.textContent || '');
    };

    const handleMouseDown = (e: MouseEvent) => {
      setIsMouseDown(true);
    };

    const handleMouseUp = () => {
      setIsMouseDown(false);
    };

    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
      if (isMouseDownRef.current || uiStateRef.current === 'IDLE') {
        setSelectedPos({ x: e.clientX, y: e.clientY });
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mousemove', handleMouseMove);

    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  useEffect(() => {
    if (rects.length > 0 && selectionText.trim().length > 0) {
      if (uiStateRef.current === 'IDLE') {
        setUiState('SELECTED');
        setSelectedPos({ x: mousePos.x, y: mousePos.y });
      }
    }
  }, [rects, selectionText]);

  const [copied, setCopied] = useState(false);

  const handleAction = (action: 'copy' | 'define') => {
    if (action === 'copy') {
      navigator.clipboard.writeText(selectionText);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        window.getSelection()?.removeAllRanges();
        setRects([]);
        setUiState('IDLE');
      }, 1000);
    } else if (action === 'define') {
      setUiState('GENERATING');
      
      Promise.all([
        fetch('/api/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: selectionText, context: selectionContext })
        })
        .then(r => r.json())
        .then(data => {
          // Preload image so it appears instantly with text (max 3 sec wait)
          return new Promise((resolve) => {
            if (!data.imageUrl) {
              resolve(data);
              return;
            }
            const img = new Image();
            const timer = setTimeout(() => resolve(data), 3000);
            img.onload = () => { clearTimeout(timer); resolve(data); };
            img.onerror = () => { clearTimeout(timer); resolve(data); };
            img.src = data.imageUrl;
          });
        })
      ])
      .then(([data]: any) => {
        if (data.imageUrl && uiStateRef.current === 'GENERATING') {
          setImageUrl(data.imageUrl);
          setExplanation(data.explanation || null);
          setSynonyms(data.synonyms || null);
          setPartOfSpeech(data.partOfSpeech || null);
          setUiState('DONE');
        } else if (data.error && uiStateRef.current === 'GENERATING') {
           setUiState('IDLE');
           console.error(data.error);
        }
      })
      .catch(err => {
        console.error(err);
        if (uiStateRef.current === 'GENERATING') {
           setUiState('IDLE');
        }
      });
    }
  };

  const tooltipPos = uiState === 'SELECTED' ? selectedPos : mousePos;
  const showTooltip = uiState === 'GENERATING' || uiState === 'DONE' || uiState === 'SELECTED';

  const handleSearch = async (query: string) => {
    if (!query.trim()) return;
    setIsSearching(true);
    
    if (articleParagraphs.length === 0) {
      setArticleParagraphs([
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Cras cursus quam vel diam egestas, non elementum turpis finibus. Sed feugiat, justo accumsan feugiat sagittis, enim ex hendrerit turpis, auctor finibus eros odio ut purus. Sed sit amet mi tristique, fermentum elit id, mollis neque.",
        "Curabitur facilisis varius enim ac dictum. Pellentesque suscipit tortor ac ex interdum, et interdum eros vulputate. Quisque tristique magna eu congue eleifend.",
        "Integer laoreet congue elit, vel dignissim lorem feugiat non. Cras pellentesque lectus a iaculis porta. Nunc sit amet lorem auctor, mattis risus ac, mollis turpis."
      ]);
    }

    try {
      const res = await fetch('/api/generate-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (data.title && data.paragraphs) {
        // We do not overwrite the header text anymore
        setArticleParagraphs(data.paragraphs);
      }
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className={`w-full min-h-screen ${showTooltip && uiState === 'GENERATING' ? 'cursor-none' : ''}`}>
      <div className={`w-full max-w-[600px] mx-auto px-8 sm:px-16 min-h-screen pt-8 pb-24 font-sans leading-relaxed text-lg relative bg-[#3b82f6] flex flex-col transition-colors duration-300 ${showTooltip ? 'text-[var(--color-primary-text)] sm:text-[rgba(51,51,51,0.3)]' : 'text-[var(--color-primary-text)]'}`}>
        
        {/* Top Extension Hub Banner */}
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => setShowExtensionModal(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider bg-black text-[#3b82f6] border-2 border-black rounded-full shadow-md hover:scale-105 transition-transform cursor-pointer"
          >
            <Puzzle className="w-4 h-4 text-[#3b82f6]" />
            <span>Get Chrome Extension</span>
          </button>
        </div>

        {showWelcome ? (
          <div className="flex-1 flex flex-col justify-center gap-[12px]">
            <h1 className="text-4xl font-semibold tracking-tight">
              Welcome to <span className="block sm:inline">SnapSense</span>
            </h1>
            <p className="text-xl leading-relaxed font-medium">
              Enjoy the interactive reading experience where you can highlight any word to get an instant definition with contextual images.
            </p>
            <button 
              onClick={handleEnterClick}
              className="w-full h-[56px] border-[2.5px] border-black bg-[#3b82f6] text-black font-semibold text-lg hover:bg-[#2563eb] transition-colors"
            >
              Enter
            </button>
          </div>
        ) : (
          <>
            <div className="mb-12 flex items-center h-[56px] gap-3">
              <button
                onClick={() => setShowWelcome(true)}
                className="h-full aspect-square flex items-center justify-center border-[2.5px] border-black bg-[#3b82f6] shrink-0"
              >
                <ArrowLeft className="w-6 h-6 text-black" />
              </button>
              
              <div className="flex-1 h-full border-[2.5px] border-black bg-[#3b82f6] flex items-center px-4">
                <input
                  ref={inputRef}
                  autoFocus
                  value={headerText}
                  onChange={(e) => {
                    autoTypeActive.current = false;
                    setIsTyping(false);
                    setHeaderText(e.target.value);
                  }}
                  onFocus={() => {
                    autoTypeActive.current = false;
                    setIsTyping(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearch(headerText);
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Type something here"
                  className="w-full bg-transparent focus:outline-none text-xl font-medium text-[var(--color-primary-text)] placeholder-[rgba(51,51,51,0.5)]"
                  spellCheck={false}
                />
              </div>

              <button
                onClick={() => {
                  if (articleParagraphs.length > 0) {
                    setHeaderText('');
                    setArticleParagraphs([]);
                    inputRef.current?.focus();
                  } else {
                    handleSearch(headerText);
                  }
                }}
                className="h-full aspect-square flex items-center justify-center border-[2.5px] border-black bg-[#3b82f6] shrink-0"
              >
                {articleParagraphs.length > 0 ? (
                  <X className="w-6 h-6 text-black" />
                ) : (
                  <Search className="w-6 h-6 text-black" />
                )}
              </button>
            </div>
            {articleParagraphs.map((p, i) => (
              <ScrambleParagraph key={i} text={p} isSearching={isSearching} />
            ))}
          </>
        )}
      </div>

      <AnimatePresence>
        {showTooltip && (
          <>
            {/* Desktop Tooltip */}
            <div
              className="fixed hidden sm:flex pointer-events-none z-40 items-start gap-3 transition-transform duration-[50ms]"
              style={{
                left: tooltipPos.x,
                top: tooltipPos.y,
                transform: `translate(16px, 16px)`
              }}
            >
              {uiState === 'SELECTED' && (
                <div className="flex gap-2 p-2 bg-black rounded-xl pointer-events-auto shadow-xl">
                  <button 
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleAction('copy')}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        <span className="text-green-400">Copied!</span>
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                        Copy
                      </>
                    )}
                  </button>
                  <button 
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleAction('define')}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-black bg-[#3b82f6] hover:bg-blue-600 rounded-lg transition-colors cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    Meaning
                  </button>
                </div>
              )}
              {uiState === 'GENERATING' && (
                <>
                  <PixelArtLoader />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    transition={{ duration: 0.2, type: 'spring', bounce: 0.4 }}
                    className="overflow-hidden pointer-events-none flex flex-col w-[304px] bg-black rounded-2xl rounded-tl-none p-5"
                  >
                    <div className="pb-5 shrink-0 flex flex-col gap-2.5">
                      <div className="h-4 bg-gray-300 rounded-xl w-full animate-pulse flex-shrink-0"></div>
                      <div className="h-4 bg-gray-300 rounded-xl w-11/12 animate-pulse flex-shrink-0"></div>
                      <div className="h-4 bg-gray-300 rounded-xl w-4/5 animate-pulse flex-shrink-0"></div>
                    </div>
                    <div className="w-full h-48 sm:h-56 shrink-0 bg-gray-400 rounded-xl animate-pulse"></div>
                  </motion.div>
                </>
              )}
              {uiState === 'DONE' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.2, type: 'spring', bounce: 0.4 }}
                  className="overflow-hidden pointer-events-none flex flex-col w-[320px] bg-black rounded-2xl rounded-tl-none p-5"
                >
                  {explanation && (
                    <div className="pb-5 shrink-0 flex flex-col gap-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg font-bold text-white capitalize">{selectionText}</span>
                        {partOfSpeech && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#3b82f6] bg-gray-800 px-2 py-0.5 rounded-md">
                            {partOfSpeech}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-white leading-relaxed font-medium">
                        {explanation}
                      </p>
                      {synonyms && synonyms.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="text-xs text-gray-400 font-medium mr-1 my-auto">Synonyms:</span>
                          {synonyms.map((syn, idx) => (
                            <span key={idx} className="text-xs bg-gray-800 text-gray-300 px-2 py-1 rounded-md">
                              {syn}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {imageUrl && (
                    <div className="w-full h-48 sm:h-56 shrink-0 bg-gray-900 flex items-center justify-center overflow-hidden rounded-xl">
                      <img 
                        src={imageUrl} 
                        alt="Generated visual context" 
                        className="w-full h-full object-cover" 
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://loremflickr.com/400/400/${encodeURIComponent(selectionText)}?lock=1`;
                        }}
                      />
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            {/* Mobile Bottom Sheet */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-x-0 bottom-0 z-50 flex sm:hidden flex-col bg-white rounded-t-3xl p-6 shadow-[0_-10px_40px_rgba(0,0,0,0.15)] pointer-events-auto"
              style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
            >
              <div className="w-12 h-1.5 bg-gray-200 rounded-full mx-auto mb-6"></div>
              {uiState === 'SELECTED' && (
                <div className="flex gap-3 justify-center mb-4">
                  <button 
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleAction('copy')}
                    className="flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold text-white bg-gray-900 rounded-xl active:bg-gray-800"
                  >
                    {copied ? (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        <span className="text-green-400">Copied!</span>
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                        Copy
                      </>
                    )}
                  </button>
                  <button 
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleAction('define')}
                    className="flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold text-black bg-[#3b82f6] rounded-xl active:bg-blue-600"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    Meaning
                  </button>
                </div>
              )}
              {uiState === 'GENERATING' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2.5 mb-4">
                    <div className="h-4 bg-gray-200 rounded-xl w-full animate-pulse"></div>
                    <div className="h-4 bg-gray-200 rounded-xl w-11/12 animate-pulse"></div>
                    <div className="h-4 bg-gray-200 rounded-xl w-4/5 animate-pulse"></div>
                  </div>
                  <div className="w-full h-48 bg-gray-200 rounded-xl animate-pulse"></div>
                </div>
              )}
              {uiState === 'DONE' && (
                <div className="flex flex-col gap-4">
                  {explanation && (
                    <div className="flex flex-col gap-2 mb-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xl font-bold text-gray-900 capitalize">{selectionText}</span>
                        {partOfSpeech && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-black bg-[#3b82f6] px-2 py-0.5 rounded-md">
                            {partOfSpeech}
                          </span>
                        )}
                      </div>
                      <div className="text-base text-gray-800 leading-relaxed font-medium">
                        {explanation}
                      </div>
                      {synonyms && synonyms.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="text-sm text-gray-500 font-medium mr-1 my-auto">Synonyms:</span>
                          {synonyms.map((syn, idx) => (
                            <span key={idx} className="text-xs bg-gray-100 border border-gray-200 text-gray-700 px-2 py-1 rounded-md">
                              {syn}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {imageUrl && (
                    <div className="w-full h-48 bg-gray-50 flex items-center justify-center overflow-hidden rounded-xl">
                      <img src={imageUrl} alt="Generated visual context" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
      {/* Chrome Extension Modal */}
      <AnimatePresence>
        {showExtensionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-2xl max-h-[90vh] bg-[#0f172a] text-white rounded-2xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#3b82f6] text-black rounded-xl">
                    <Puzzle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      SnapSense Chrome Extension
                      <span className="text-[10px] font-extrabold uppercase bg-[#3b82f6] text-black px-2 py-0.5 rounded-full">
                        Manifest V3
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      Use SnapSense on any website (Wikipedia, Medium, News, Docs, etc.)
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowExtensionModal(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Content - Scrollable */}
              <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
                
                {/* Primary Download Banner */}
                <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700/60 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-white text-base mb-1">Download Chrome Extension Package</h4>
                    <p className="text-xs text-slate-300">
                      Includes manifest.json, content.js, styles.css, background worker, & settings popup.
                    </p>
                  </div>
                  <button
                    onClick={downloadExtensionZip}
                    disabled={downloadingZip}
                    className="w-full sm:w-auto px-5 py-3 bg-[#3b82f6] hover:bg-blue-600 text-black font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-blue-500/10 cursor-pointer shrink-0"
                  >
                    {downloadingZip ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-black" />
                        <span>Building Zip...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 text-black" />
                        <span>Download Extension (.zip)</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Step-by-Step Installation Guide */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#3b82f6] mb-3">
                    5-Step Installation Guide in Chrome
                  </h4>
                  <div className="space-y-3">
                    <div className="flex gap-3 items-start p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                      <span className="w-6 h-6 rounded-full bg-[#3b82f6] text-black font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div>
                        <p className="font-semibold text-white">Download & Extract</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Click <strong>Download Extension (.zip)</strong> above and extract the downloaded zip file to a folder on your computer.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3 items-start p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                      <span className="w-6 h-6 rounded-full bg-[#3b82f6] text-black font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div>
                        <p className="font-semibold text-white">Open Chrome Extensions Page</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Open Google Chrome and navigate to <code className="px-1.5 py-0.5 rounded bg-slate-800 text-blue-300 font-mono text-[11px]">chrome://extensions</code> in your address bar.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3 items-start p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                      <span className="w-6 h-6 rounded-full bg-[#3b82f6] text-black font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div>
                        <p className="font-semibold text-white">Enable Developer Mode</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Toggle on the <strong>Developer mode</strong> switch located in the top-right corner of the Extensions page.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3 items-start p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                      <span className="w-6 h-6 rounded-full bg-[#3b82f6] text-black font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        4
                      </span>
                      <div>
                        <p className="font-semibold text-white">Load Unpacked Extension</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Click the <strong>Load unpacked</strong> button on the top-left and select your unzipped <code className="px-1.5 py-0.5 rounded bg-slate-800 text-blue-300 font-mono text-[11px]">snapsense-extension</code> directory.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3 items-start p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                      <span className="w-6 h-6 rounded-full bg-[#3b82f6] text-black font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        5
                      </span>
                      <div>
                        <p className="font-semibold text-white">Start Snapping Anywhere!</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Go to any webpage (e.g., Wikipedia, Medium, news articles), highlight any word or term, and click <strong>Meaning</strong> in the floating tooltip!
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Feature Specs */}
                <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-green-400" /> Auto Text Selection Capture
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-green-400" /> Floating Tooltip & Card
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-green-400" /> AI Contextual Image Search
                  </span>
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
