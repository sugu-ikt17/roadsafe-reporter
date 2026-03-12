import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Upload,
  MapPin,
  Send,
  X,
  CheckCircle2,
  Crosshair,
  ImageIcon,
  FlipHorizontal,
  Circle,
} from 'lucide-react';
import { HAZARD_TYPES, HazardType } from '../types';
import { addReport, uploadImage } from '../store';
import { analyzeImage, AIAnalysisResult, getHazardFromAI } from '../utils/aiAnalysis';

interface Props {
  userId: string;
  onReportSubmitted: () => void;
}

export default function ReportPage({ userId, onReportSubmitted }: Props) {
  const navigate = useNavigate();
  const [hazardType, setHazardType] = useState<HazardType | ''>('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI Analysis
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);
  const [aiProgress, setAiProgress] = useState(0);

  // Camera modal
  const [showCamera, setShowCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturing, setCapturing] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    captureLocation();
  }, []);

  // ─── Camera helpers ──────────────────────────────────────
  const startCamera = useCallback(async (mode: 'environment' | 'user') => {
    setCameraError('');
    try {
      // Stop any existing stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: any) {
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow camera access and try again.'
          : `Camera error: ${err.message}`
      );
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  }, []);

  const openCamera = async () => {
    setShowCamera(true);
    await startCamera(facingMode);
  };

  const closeCamera = () => {
    stopCamera();
    setShowCamera(false);
    setCameraError('');
  };

  const flipCamera = async () => {
    const newMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(newMode);
    await startCamera(newMode);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    setCapturing(true);
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `photo_${Date.now()}.jpg`, { type: 'image/jpeg' });
        setImageFile(file);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setImageUrl(dataUrl);
        stopCamera();
        setShowCamera(false);
        setCameraError('');
        setTimeout(() => setCapturing(false), 300);
        runAiAnalysis(dataUrl);
      },
      'image/jpeg',
      0.9
    );
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // ─── Location ─────────────────────────────────────────────
  const captureLocation = () => {
    setLocationLoading(true);
    setLocationError('');
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude);
          setLongitude(pos.coords.longitude);
          setLocationLoading(false);
        },
        (err) => {
          console.warn('Geolocation error:', err);
          setLatitude(28.6139 + (Math.random() - 0.5) * 0.02);
          setLongitude(77.2090 + (Math.random() - 0.5) * 0.02);
          setLocationError('Using approximate location');
          setLocationLoading(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setLatitude(28.6139);
      setLongitude(77.2090);
      setLocationError('Geolocation not supported');
      setLocationLoading(false);
    }
  };

  // ─── AI Analysis ──────────────────────────────────────────
  const runAiAnalysis = async (source: string | File) => {
    setAiAnalyzing(true);
    setAiResult(null);
    setAiProgress(0);
    const interval = setInterval(() => {
      setAiProgress(prev => Math.min(prev + Math.random() * 15 + 5, 90));
    }, 200);
    try {
      const result = await analyzeImage(source);
      clearInterval(interval);
      setAiProgress(100);
      setAiResult(result);
      // Auto-suggest hazard type from AI detection if confidence is high enough
      const suggested = getHazardFromAI(result.detected);
      if (suggested && result.confidence >= 60) {
        setHazardType(suggested as HazardType);
      }
    } catch (err) {
      clearInterval(interval);
      console.warn('AI analysis failed:', err);
    } finally {
      setAiAnalyzing(false);
    }
  };

  // ─── File upload ──────────────────────────────────────────
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be less than 5MB');
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setImageUrl(dataUrl);
      runAiAnalysis(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  // ─── Submit ──────────────────────────────────────────────
  const handleSubmit = async () => {
    setError('');
    if (!hazardType) { setError('Please select a hazard type'); return; }
    if (!description.trim()) { setError('Please add a description'); return; }
    if (latitude === null || longitude === null) { setError('Location not captured'); return; }

    setSubmitting(true);
    try {
      let finalImageUrl = imageUrl;
      if (imageFile) {
        finalImageUrl = await uploadImage(imageFile);
      }
      await addReport({
        user_id: userId,
        image_url: finalImageUrl,
        hazard_type: hazardType as HazardType,
        description: description.trim(),
        latitude,
        longitude,
        ai_detected: aiResult?.detected || undefined,
        ai_severity: aiResult?.severity || undefined,
        ai_confidence: aiResult?.confidence || undefined,
      });
      setSubmitted(true);
      onReportSubmitted();
    } catch (err: any) {
      setError(err.message || 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-4 animate-bounce">
          <CheckCircle2 size={40} className="text-green-600" />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Report Submitted!</h2>
        <p className="text-gray-500 mb-6 max-w-sm">
          Thank you for helping make our roads safer. Your report has been logged and will be reviewed by authorities.
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => {
              setSubmitted(false);
              setHazardType('');
              setDescription('');
              setImageUrl('');
              setImageFile(null);
              setError('');
              captureLocation();
            }}
            className="px-5 py-2.5 bg-primary-600 text-white rounded-xl font-semibold shadow-lg"
          >
            Report Another
          </button>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-semibold"
          >
            Go Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* ── Camera Modal ── */}
      {showCamera && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          {/* Video preview */}
          <div className="flex-1 relative overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Error overlay */}
            {cameraError && (
              <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6">
                <div className="bg-white rounded-2xl p-5 text-center max-w-xs">
                  <Camera size={36} className="text-gray-400 mx-auto mb-3" />
                  <p className="text-sm text-gray-700 font-medium mb-4">{cameraError}</p>
                  <button
                    onClick={closeCamera}
                    className="w-full py-2.5 bg-primary-600 text-white rounded-xl text-sm font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}

            {/* Top bar */}
            <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-4">
              <button
                onClick={closeCamera}
                className="w-10 h-10 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center text-white"
              >
                <X size={20} />
              </button>
              <button
                onClick={flipCamera}
                className="w-10 h-10 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center text-white"
              >
                <FlipHorizontal size={20} />
              </button>
            </div>

            {/* Shutter guide */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-64 h-48 border-2 border-white/40 rounded-2xl" />
            </div>
          </div>

          {/* Bottom controls */}
          <div className="bg-black pb-8 pt-4 flex items-center justify-center">
            <button
              onClick={capturePhoto}
              disabled={!!cameraError || capturing}
              className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center disabled:opacity-50 active:scale-95 transition-transform"
            >
              <Circle size={52} className="text-white fill-white" />
            </button>
          </div>
        </div>
      )}

      {/* ── Main Form ── */}
      <div className="p-4 pb-6 space-y-4">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
            <X size={16} className="shrink-0" />
            {error}
            <button onClick={() => setError('')} className="ml-auto"><X size={14} /></button>
          </div>
        )}

        {/* Photo Section */}
        <div>
         <label className="block text-sm font-semibold text-gray-700 mb-2">📸 Photo Evidence</label>
          {imageUrl ? (
            <div className="relative rounded-2xl overflow-hidden shadow-md">
              <img src={aiResult?.annotated_image || imageUrl} alt="Hazard" className="w-full h-48 object-cover" />
              <button
                onClick={() => { setImageUrl(''); setImageFile(null); setAiResult(null); setAiProgress(0); }}
                className="absolute top-2 right-2 w-8 h-8 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center text-white"
              >
                <X size={16} />
              </button>
              {aiResult?.annotated_image && (
                <div className="absolute bottom-2 left-2 px-2 py-1 bg-black/60 backdrop-blur-sm rounded-lg text-[10px] font-bold text-green-300 flex items-center gap-1">
                  🤖 AI Annotated • {aiResult.detection_count} issue{aiResult.detection_count !== 1 ? 's' : ''} found
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={openCamera}
                className="border-2 border-dashed border-primary-300 bg-primary-50 rounded-2xl p-6 flex flex-col items-center gap-2 text-primary-600 hover:border-primary-400 transition active:scale-95"
              >
                <Camera size={28} />
                <span className="text-sm font-medium">Take Photo</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-gray-300 bg-gray-50 rounded-2xl p-6 flex flex-col items-center gap-2 text-gray-500 hover:border-gray-400 transition active:scale-95"
              >
                <Upload size={28} />
                <span className="text-sm font-medium">Upload</span>
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            style={{ display: 'none' }}
          />
          <p className="text-xs text-gray-400 mt-1.5 flex items-center gap-1">
            <ImageIcon size={12} /> Optional • Max 5MB • JPEG, PNG
          </p>

          {/* ── AI Analysis Results ── */}
          {aiAnalyzing && (
            <div className="mt-3 bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-200 rounded-2xl p-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center">
                  <span className="text-lg animate-pulse">🤖</span>
                </div>
                <div className="flex-1">
                  <div className="text-sm font-bold text-indigo-700">AI Analyzing Image...</div>
                  <div className="text-[11px] text-indigo-400">Detecting road damage patterns</div>
                </div>
              </div>
              <div className="w-full bg-indigo-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-indigo-500 to-purple-500 h-full rounded-full transition-all duration-300"
                  style={{ width: `${aiProgress}%` }}
                />
              </div>
            </div>
          )}

          {aiResult && !aiAnalyzing && (
            <div className="mt-3 bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-indigo-100 rounded-xl flex items-center justify-center">
                  <span className="text-lg">🤖</span>
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider">AI Detection</div>
                  <div className="text-sm font-bold text-indigo-800">
                    {aiResult.detected === 'No Damage' ? 'No visible road hazard detected' : aiResult.detected}
                  </div>
                </div>
                <div className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  aiResult.severity === 'High' ? 'bg-red-100 text-red-700' :
                  aiResult.severity === 'Medium' ? 'bg-amber-100 text-amber-700' :
                  'bg-green-100 text-green-700'
                }`}>
                  {aiResult.severity} Severity
                </div>
              </div>
              {/* Confidence bar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-indigo-500">Confidence</span>
                  <span className="text-[11px] font-bold text-indigo-700">{aiResult.confidence}%</span>
                </div>
                <div className="w-full bg-indigo-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      aiResult.confidence > 85 ? 'bg-gradient-to-r from-green-400 to-emerald-500' :
                      aiResult.confidence > 70 ? 'bg-gradient-to-r from-indigo-400 to-purple-500' :
                      'bg-gradient-to-r from-amber-400 to-orange-500'
                    }`}
                    style={{ width: `${aiResult.confidence}%` }}
                  />
                </div>
              </div>
              {/* Detection list */}
              {aiResult.detections.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Detected Issues</div>
                  {aiResult.detections.map((det, i) => (
                    <div key={i} className="flex items-center gap-2 bg-white/60 rounded-lg px-3 py-1.5">
                      <span className={`w-2 h-2 rounded-full ${
                        det.label === 'pothole' ? 'bg-red-500' :
                        det.label === 'crack' ? 'bg-orange-500' :
                        det.label === 'water_clogging' ? 'bg-blue-500' :
                        'bg-yellow-500'
                      }`} />
                      <span className="text-xs font-semibold text-slate-700 flex-1 capitalize">{det.label.replace('_', ' ')}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        det.severity === 'High' ? 'bg-red-100 text-red-600' :
                        det.severity === 'Medium' ? 'bg-amber-100 text-amber-600' :
                        'bg-green-100 text-green-600'
                      }`}>{det.severity}</span>
                      <span className="text-[10px] font-bold text-indigo-600">{Math.round(det.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-[10px] text-indigo-400 flex items-center gap-1">
                ⚡ Processed in {(aiResult.processing_time_ms / 1000).toFixed(1)}s
                {aiResult.detected !== 'No Damage' && (
                  aiResult.confidence >= 60 
                    ? ' • Hazard type auto-selected' 
                    : ' • Hazard type suggested (Low Confidence)'
                )}
                {aiResult.annotated_image && ' • Bounding boxes drawn'}
              </div>
            </div>
          )}
        </div>

        {/* Hazard Type */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">⚠️ Hazard Type</label>
          <div className="grid grid-cols-2 gap-2">
            {HAZARD_TYPES.map(type => (
              <button
                key={type.value}
                onClick={() => setHazardType(type.value)}
                className={`flex items-center gap-2.5 p-3 rounded-xl border-2 transition-all text-left active:scale-95 ${
                  hazardType === type.value
                    ? 'border-primary-500 bg-primary-50 shadow-md'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <span className="text-xl">{type.emoji}</span>
                <span className={`text-sm font-medium ${hazardType === type.value ? 'text-primary-700' : 'text-gray-700'}`}>
                  {type.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">📝 Description</label>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Describe the road hazard in detail. Include size, severity, and any landmarks nearby..."
            rows={3}
            maxLength={500}
            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
          />
          <div className="text-xs text-gray-400 text-right mt-1">{description.length}/500</div>
        </div>

        {/* Location */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">📍 Location</label>
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
            {locationLoading ? (
              <div className="flex items-center gap-3 text-gray-500">
                <Crosshair size={20} className="animate-spin" />
                <span className="text-sm">Capturing GPS location...</span>
              </div>
            ) : latitude && longitude ? (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center shrink-0">
                  <MapPin size={20} className="text-green-600" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-gray-800">Location Captured ✓</div>
                  <div className="text-xs text-gray-500">{latitude.toFixed(6)}, {longitude.toFixed(6)}</div>
                  {locationError && <div className="text-xs text-amber-600 mt-0.5">{locationError}</div>}
                </div>
                <button
                  onClick={captureLocation}
                  className="text-xs text-primary-600 font-semibold px-3 py-1.5 bg-primary-50 rounded-lg"
                >
                  Refresh
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <MapPin size={20} className="text-red-500" />
                <span className="text-sm text-red-600">Failed to get location</span>
                <button onClick={captureLocation} className="ml-auto text-xs text-primary-600 font-semibold">Retry</button>
              </div>
            )}
          </div>
        </div>

        {/* Submit */}
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-primary-500/30 disabled:opacity-50 flex items-center justify-center gap-2 text-base active:scale-95"
        >
          {submitting ? (
            <>
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Submitting Report...
            </>
          ) : (
            <>
              <Send size={20} />
              Submit Report
            </>
          )}
        </button>
      </div>
    </>
  );
}
