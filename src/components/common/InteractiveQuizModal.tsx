import React, { useState, useEffect } from 'react';
import {
  HelpCircle,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Award,
  ArrowRight,
  X,
  Sparkles,
} from 'lucide-react';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface InteractiveQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  passingScore?: number; // e.g. 80
  timeLimitMinutes?: number;
  questions?: QuizQuestion[];
  onComplete: (scorePercentage: number, passed: boolean) => void;
}

const defaultElectricalSafetyQuestions: QuizQuestion[] = [
  {
    id: 'q1',
    question: 'Under IEEE / IS 732 standards, what is the mandatory minimum approach boundary distance for uninsulated 33kV outdoor switchyard busbars?',
    options: [
      '0.5 meters (1.6 feet)',
      '1.5 meters (5.0 feet)',
      '3.0 meters (10.0 feet)',
      '5.0 meters (16.4 feet)',
    ],
    correctIndex: 2,
    explanation: 'For 33kV systems, IS 732 & IEEE standards enforce a 3.0-meter restricted approach boundary for unqualified personnel.',
  },
  {
    id: 'q2',
    question: 'When performing Lockout / Tagout (LOTO) isolation on a high-voltage substation breaker, which step is strictly mandatory before touching busbars?',
    options: [
      'Visual inspection only',
      'Contact resistance measurement',
      'Test for absence of voltage with an accredited detector followed by applying portable earth grounding sticks',
      'Immediately energize the auxiliary backup supply',
    ],
    correctIndex: 2,
    explanation: 'Verification of zero electrical potential followed by applying portable discharge grounding clamps is mandatory under ISO 17025 / CEA regulations.',
  },
  {
    id: 'q3',
    question: 'What is the minimum insulation resistance threshold acceptable during a 1-minute 5000V Megger test on an 11kV/415V distribution transformer at 30°C?',
    options: [
      '10 Mega-ohms',
      '100 Mega-ohms',
      '1000 Mega-ohms (1 Giga-ohm)',
      '5000 Mega-ohms (5 Giga-ohms)',
    ],
    correctIndex: 2,
    explanation: 'According to IEEE 43-2000, 11kV high-voltage windings require an absolute minimum insulation resistance of 1000 MΩ (1 GΩ) at normalized 30°C.',
  },
  {
    id: 'q4',
    question: 'Under the POSH Act 2013 and ZKC India HR policy, within what time period must an inquiry into a workplace complaint be completed by the Internal Committee (IC)?',
    options: [
      '30 days from date of receipt',
      '60 days from date of receipt',
      '90 days from date of receipt',
      '180 days from date of receipt',
    ],
    correctIndex: 2,
    explanation: 'Section 11(4) of the Sexual Harassment of Women at Workplace Act 2013 mandates inquiry completion within 90 calendar days.',
  },
  {
    id: 'q5',
    question: 'What is the certified dielectric withstand rating for ISO 17025 Class 2 insulated high-voltage rubber gloves?',
    options: [
      '1,000 Volts (1 kV)',
      '7,500 Volts (7.5 kV)',
      '17,000 Volts (17 kV AC proof test)',
      '36,000 Volts (36 kV AC proof test)',
    ],
    correctIndex: 2,
    explanation: 'Class 2 dielectric electrician gloves have a maximum use voltage of 17,000V AC (tested to 20,000V proof test).',
  },
];

export const InteractiveQuizModal: React.FC<InteractiveQuizModalProps> = ({
  isOpen,
  onClose,
  title,
  passingScore = 80,
  timeLimitMinutes = 10,
  questions = defaultElectricalSafetyQuestions,
  onComplete,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(timeLimitMinutes * 60);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [calculatedScore, setCalculatedScore] = useState(0);
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCurrentIndex(0);
      setSelectedAnswers({});
      setIsSubmitted(false);
      setTimeLeftSeconds(timeLimitMinutes * 60);
      return;
    }

    const timer = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, timeLimitMinutes]);

  if (!isOpen) return null;

  const currentQ = questions[currentIndex];
  const minutes = Math.floor(timeLeftSeconds / 60);
  const seconds = timeLeftSeconds % 60;
  const progressPercent = Math.round(((currentIndex + 1) / questions.length) * 100);

  const handleSelectOption = (optionIndex: number) => {
    if (isSubmitted) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentIndex]: optionIndex }));
  };

  const handleSubmitQuiz = () => {
    let correctCount = 0;
    questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctIndex) {
        correctCount += 1;
      }
    });

    const finalPct = Math.round((correctCount / questions.length) * 100);
    const isPass = finalPct >= passingScore;
    setCalculatedScore(finalPct);
    setPassed(isPass);
    setIsSubmitted(true);
    onComplete(finalPct, isPass);
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setCurrentIndex(0);
    setIsSubmitted(false);
    setTimeLeftSeconds(timeLimitMinutes * 60);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/80 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 uppercase">
              Interactive Statutory Assessment Engine
            </span>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
              {title}
            </h3>
          </div>

          <div className="flex items-center gap-3">
            {!isSubmitted && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-mono text-xs font-bold">
                <Clock className="w-3.5 h-3.5 animate-spin" />
                {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
              </div>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quiz Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {!isSubmitted ? (
            <>
              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-slate-500">
                  <span>Question {currentIndex + 1} of {questions.length}</span>
                  <span>Passing Threshold: {passingScore}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Question Statement */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                  {currentQ.question}
                </h4>
              </div>

              {/* Options */}
              <div className="space-y-2.5">
                {currentQ.options.map((option, optIdx) => {
                  const isSelected = selectedAnswers[currentIndex] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => handleSelectOption(optIdx)}
                      className={`w-full text-left p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm font-medium transition-all flex items-start gap-3 ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span className="leading-relaxed">{option}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* Results Screen */
            <div className="text-center py-6 space-y-5 animate-in zoom-in-95">
              <div
                className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center shadow-lg ${
                  passed
                    ? 'bg-emerald-500 text-white'
                    : 'bg-red-500 text-white'
                }`}
              >
                {passed ? <CheckCircle2 className="w-10 h-10" /> : <XCircle className="w-10 h-10" />}
              </div>

              <div>
                <span
                  className={`text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full ${
                    passed
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                  }`}
                >
                  {passed ? 'ASSESSMENT PASSED ✓' : 'ASSESSMENT FAILED'}
                </span>
                <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                  {calculatedScore}%
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Required passing score: {passingScore}% · Correct:{' '}
                  {Math.round((calculatedScore / 100) * questions.length)} of {questions.length} questions
                </p>
              </div>

              <div className="p-4 max-w-md mx-auto rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-left space-y-2">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  Prerequisite Engine Evaluation:
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  {passed
                    ? 'All prerequisite criteria satisfied! Subsequent technical training stage and checklist milestone fcl-12 have been automatically unlocked.'
                    : 'The score is below the required 80% passing threshold. Please review the safety guidelines and retake the assessment.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between">
          {!isSubmitted ? (
            <>
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => prev - 1)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100"
              >
                Previous
              </button>

              <div className="flex items-center gap-2">
                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((prev) => prev + 1)}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-xs flex items-center gap-1.5"
                  >
                    Next Question <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs flex items-center gap-1.5"
                  >
                    Submit Assessment <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="w-full flex items-center justify-between">
              {!passed ? (
                <button
                  type="button"
                  onClick={handleRetake}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retake Quiz
                </button>
              ) : (
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5">
                  <Award className="w-4 h-4" /> Certificate Milestone Eligible
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-xs"
              >
                Done / Return to Journey
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
