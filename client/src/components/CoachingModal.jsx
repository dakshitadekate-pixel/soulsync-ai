import React from 'react';
import {
  Sparkles,
  X,
  Award,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  TrendingUp,
  Lightbulb
} from 'lucide-react';

export default function CoachingModal({ isOpen, onClose, feedbackData, onSaveToVault }) {
  if (!isOpen || !feedbackData) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-stone-200/90 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl p-6 sm:p-8 space-y-6">
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-stone-100 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold mb-1.5 border border-amber-200/60">
              <Sparkles className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              <span>Session Coaching Report</span>
            </div>
            <h3 className="text-xl font-bold text-stone-900">
              Communication & Vocabulary Growth
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Here is your post-conversation language feedback and power words bank.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Score Summary Grid */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-stone-200/80">
            <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">Clarity</span>
            <div className="text-2xl font-bold text-stone-900 mt-1">{feedbackData.clarityScore}%</div>
            <span className="text-[10px] text-emerald-600 font-medium">Strong expression</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-stone-200/80">
            <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">Vocabulary</span>
            <div className="text-2xl font-bold text-stone-900 mt-1">{feedbackData.vocabularyScore}%</div>
            <span className="text-[10px] text-amber-600 font-medium">Elevating</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-stone-200/80">
            <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">Fluency</span>
            <div className="text-2xl font-bold text-stone-900 mt-1">{feedbackData.fluencyScore}%</div>
            <span className="text-[10px] text-indigo-600 font-medium">Smooth tone</span>
          </div>
        </div>

        {/* Summary Note */}
        <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80 text-xs text-stone-700 leading-relaxed flex items-start gap-3">
          <Award className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-stone-900">Coach's Verdict: </span>
            {feedbackData.summary}
          </div>
        </div>

        {/* Power Words / Vocabulary Upgrades Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-stone-700" />
              <span>Recommended Vocabulary Upgrades</span>
            </h4>
            <span className="text-[11px] text-stone-400 font-medium">Higher Word Choice</span>
          </div>

          <div className="space-y-2.5">
            {feedbackData.powerWords?.map((item, index) => (
              <div
                key={index}
                className="p-4 rounded-2xl border border-stone-200/90 bg-white hover:border-stone-400 transition space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="line-through text-stone-400">{item.original}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                    <span className="font-bold text-stone-900 bg-stone-100 px-2.5 py-0.5 rounded-lg text-sm">
                      {item.upgrade}
                    </span>
                  </div>
                  <span className="text-[10px] font-medium text-stone-400 italic">
                    {item.context}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed bg-[#FDFBF7] p-2.5 rounded-xl border border-stone-100">
                  <strong className="text-stone-900">How to use it: </strong>
                  {item.example}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Tips & Expression Observations */}
        <div className="space-y-2.5">
          <h4 className="text-sm font-bold text-stone-900 flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <span>Expression Polish</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {feedbackData.suggestions?.map((sug, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 text-xs">
                <span className="font-bold text-stone-900 block mb-1">{sug.observation}</span>
                <p className="text-stone-600 leading-relaxed">{sug.tip}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2 flex justify-end">
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold shadow-xs transition"
          >
            Done & Save to Growth Vault
          </button>
        </div>
      </div>
    </div>
  );
}

