
import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, X, Zap, AlertCircle, ZoomIn, Mic, MicOff, Camera, Sparkles } from 'lucide-react';
import { validateQuestImage } from '../services/geminiService';
import { LiveService } from '../services/liveService';
import { ValidationResult, UserStats } from '../types';
import { playSound } from '../services/audioService';

interface LiveLabel {
    id: string;
    text: string;
    x: number;
    y: number;
}

interface CameraCaptureProps {
  objective: string;
  onClose: () => void;
  onSuccess: (result: ValidationResult, image: string) => void;
  userStats?: UserStats;
  isDuel?: boolean;
  opponentName?: string;
}

export const CameraCapture: React.FC<CameraCaptureProps> = ({ 
  objective, onClose, onSuccess, userStats, isDuel, opponentName 
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [flashMode, setFlashMode] = useState(false);
  
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveLabels, setLiveLabels] = useState<LiveLabel[]>([]);
  const liveService = useMemo(() => new LiveService(), []);

  useEffect(() => {
    let localStream: MediaStream | null = null;
    const startCamera = async () => {
      try {
        const constraints = { video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } };
        localStream = await navigator.mediaDevices.getUserMedia(constraints);
        if (videoRef.current) {
          videoRef.current.srcObject = localStream;
          await videoRef.current.play();
        }
      } catch (err) { setError("Camera access failed."); }
    };
    startCamera();
    return () => {
      localStream?.getTracks().forEach(t => t.stop());
      liveService.disconnect();
    };
  }, [liveService]);

  const toggleLiveConnection = useCallback(async () => {
    if (isLiveActive) {
      liveService.disconnect();
      setIsLiveActive(false);
      setLiveLabels([]);
    } else {
      playSound('open');
      await liveService.connect(
        () => setIsLiveActive(true),
        () => setIsLiveActive(false),
        (e) => setError("Connection lost."),
        (level) => setAudioLevel(level),
        undefined,
        (labels) => {
            const newLabels = labels.map(text => ({
                id: Math.random().toString(36).substr(2, 9),
                text,
                x: 20 + Math.random() * 60,
                y: 30 + Math.random() * 40
            }));
            setLiveLabels(prev => [...newLabels, ...prev].slice(0, 5));
            setTimeout(() => {
                setLiveLabels(prev => prev.filter(l => !newLabels.some(nl => nl.id === l.id)));
            }, 4000);
        }
      );
    }
  }, [isLiveActive, liveService]);

  useEffect(() => {
    if (!isLiveActive || !!capturedImage) return;
    const interval = setInterval(() => {
      if (videoRef.current && canvasRef.current) {
        const canvas = canvasRef.current;
        canvas.width = 480; 
        canvas.height = 270;
        canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, 480, 270);
        liveService.sendVideoFrame(canvas.toDataURL('image/jpeg', 0.5));
      }
    }, 1200); 
    return () => clearInterval(interval);
  }, [isLiveActive, capturedImage, liveService]);

  const captureImage = useCallback(async () => {
    if (videoRef.current && canvasRef.current) {
      playSound('click');
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      setCapturedImage(dataUrl);
      setIsAnalyzing(true);

      try {
        const result = await validateQuestImage(dataUrl, objective, userStats);
        if (result.success) {
          playSound('success');
          onSuccess(result, dataUrl);
        } else {
          playSound('error');
          setError(result.message);
          setIsAnalyzing(false);
          setTimeout(() => setCapturedImage(null), 2500);
        }
      } catch (e) {
        setError("Connection issue.");
        setIsAnalyzing(false);
        setTimeout(() => setCapturedImage(null), 2500);
      }
    }
  }, [objective, userStats, onSuccess]);

  return (
    <div className="fixed inset-0 z-[150] bg-black text-white flex flex-col font-sans overflow-hidden">
      <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover transition-transform" style={{ transform: `scale(${zoom})` }} />
      <canvas ref={canvasRef} className="hidden" />
      
      {/* Visual Feedback Layer */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          {liveLabels.map(label => (
              <div 
                  key={label.id}
                  className="absolute animate-in fade-in zoom-in slide-in-from-bottom-4 duration-500"
                  style={{ left: `${label.x}%`, top: `${label.y}%` }}
              >
                  <div className="bg-white/90 backdrop-blur-md px-3 py-1 rounded-full flex items-center gap-1.5 shadow-lg border border-white/20">
                      <Sparkles size={10} className="text-primary" />
                      <span className="text-[10px] font-bold text-slate-900 whitespace-nowrap">{label.text}</span>
                  </div>
              </div>
          ))}
      </div>

      {/* Guide Interface */}
      <div className="relative z-10 flex-1 flex flex-col justify-between p-6 pt-safe pb-safe pointer-events-none">
        <div className="flex justify-between items-start pointer-events-auto">
          <div className="flex flex-col gap-3">
            <button onClick={() => setFlashMode(!flashMode)} className={`w-12 h-12 rounded-2xl flex items-center justify-center backdrop-blur-xl border transition-all ${flashMode ? 'bg-amber-400 border-amber-400 text-white' : 'bg-black/30 border-white/10'}`}><Zap size={20} fill={flashMode ? "currentColor" : "none"} /></button>
            <button onClick={toggleLiveConnection} className={`w-12 h-12 rounded-2xl flex items-center justify-center backdrop-blur-xl border transition-all ${isLiveActive ? 'bg-indigo-500 border-indigo-500 text-white' : 'bg-black/30 border-white/10 text-white/50'}`}>{isLiveActive ? <div className="flex gap-0.5">{[1,2,3].map(i=><div key={i} className="w-1 h-3 bg-white rounded-full animate-bounce" style={{animationDelay: `${i*0.1}s`}}/>)}</div> : <Mic size={20} />}</button>
          </div>
          <button onClick={onClose} className="w-12 h-12 rounded-2xl bg-black/30 backdrop-blur-xl border border-white/10 flex items-center justify-center"><X size={24} /></button>
        </div>

        {isDuel && (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 w-full max-w-xs bg-white/90 backdrop-blur-md rounded-2xl p-4 shadow-xl animate-in slide-in-from-top border border-indigo-100">
             <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-black uppercase text-indigo-600 tracking-widest">VS {opponentName}</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Racing...</span>
             </div>
             <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-indigo-500 transition-all duration-1000" style={{ width: '40%' }}></div></div>
          </div>
        )}

        <div className="flex flex-col items-center gap-6 mb-12">
            <div className="bg-white/95 backdrop-blur-md px-6 py-3 rounded-full border border-white shadow-2xl text-center">
               <span className="text-[9px] font-black uppercase text-indigo-500 block mb-1 tracking-widest">Current Quest</span>
               <h2 className="text-base font-bold text-slate-900">{objective}</h2>
            </div>

            {error && (
                <div className="bg-rose-500 text-white px-5 py-3 rounded-2xl flex items-center gap-2 shadow-2xl animate-in zoom-in">
                    <AlertCircle size={18} />
                    <span className="font-bold text-[10px] uppercase tracking-widest">{error}</span>
                </div>
            )}
        </div>

        <div className="flex flex-col items-center gap-8 pointer-events-auto">
            <div className="flex items-center gap-8">
                <div className="w-12" />
                <button onClick={captureImage} disabled={isAnalyzing || !!capturedImage} className="relative w-20 h-20 group disabled:opacity-50">
                    <div className="absolute inset-0 rounded-full border-[4px] border-white/50 transition-all duration-300 group-active:scale-110" />
                    <div className={`absolute inset-2 rounded-full bg-white transition-all duration-200 ${isAnalyzing ? 'scale-50 opacity-0' : 'scale-100'}`} />
                    {isAnalyzing && <RefreshCw className="absolute inset-0 m-auto text-white animate-spin" size={32} />}
                </button>
                <div className="flex flex-col items-center gap-2">
                   <ZoomIn size={18} className="text-white/60" />
                   <input type="range" min="1" max="3" step="0.1" value={zoom} onChange={(e) => setZoom(parseFloat(e.target.value))} className="h-24 w-1.5 bg-white/20 rounded-full appearance-none accent-white" style={{ writingMode: 'bt-lr' } as any} />
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};
