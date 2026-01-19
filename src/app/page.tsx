'use client';

import { useWebcam } from '@/hooks/useWebcam';
import { usePoseTracker } from '@/hooks/usePoseTracker';
import { PoseOverlay } from '@/components/PoseOverlay';

export default function Home() {
  const { videoRef, isLoading: webcamLoading, error: webcamError } = useWebcam();
  const { poseResult, analysisResult, isLoading: poseLoading, error: poseError } = usePoseTracker(videoRef);

  const isLoading = webcamLoading || poseLoading;
  const error = webcamError || poseError;

  // Determine status and colors based on current phase and latest evaluation
  const getStatus = () => {
    if (!analysisResult) {
      return {
        text: 'No Pose Detected',
        color: 'gray',
        bgColor: 'bg-gray-500/20',
        borderColor: 'border-gray-500/30',
        glowColor: 'shadow-gray-500/0',
        textColor: 'text-gray-400'
      };
    }

    // If we have a recent evaluation, use its grade
    const evaluation = analysisResult.latestEvaluation;
    if (evaluation) {
      switch (evaluation.overallGrade) {
        case 'excellent':
          return {
            text: 'Excellent Form',
            color: 'green',
            bgColor: 'bg-green-500/10',
            borderColor: 'border-green-500/30',
            glowColor: 'shadow-green-500/20',
            textColor: 'text-green-400'
          };
        case 'good':
          return {
            text: 'Good Form',
            color: 'green',
            bgColor: 'bg-green-500/10',
            borderColor: 'border-green-500/30',
            glowColor: 'shadow-green-500/20',
            textColor: 'text-green-400'
          };
        case 'fair':
          return {
            text: 'Fair Form',
            color: 'yellow',
            bgColor: 'bg-yellow-500/10',
            borderColor: 'border-yellow-500/30',
            glowColor: 'shadow-yellow-500/20',
            textColor: 'text-yellow-400'
          };
        case 'needs_work':
          return {
            text: 'Needs Work',
            color: 'red',
            bgColor: 'bg-red-500/10',
            borderColor: 'border-red-500/30',
            glowColor: 'shadow-red-500/20',
            textColor: 'text-red-400'
          };
      }
    }

    // Otherwise, show current phase
    return {
      text: analysisResult.currentPhase,
      color: 'blue',
      bgColor: 'bg-blue-500/10',
      borderColor: 'border-blue-500/30',
      glowColor: 'shadow-blue-500/20',
      textColor: 'text-blue-400'
    };
  };

  const status = getStatus();

  // Get issue severity color
  const getIssueColor = (severity: 'warning' | 'error') => {
    return severity === 'error' ? 'text-red-400' : 'text-yellow-400';
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Header */}
      <header className="border-b border-slate-800/50 bg-slate-950/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
                AI Posture Coach
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">Squat Form Analysis</p>
            </div>

            {/* Status Indicator */}
            <div className="flex items-center gap-3">
              <div className={`px-4 py-2 rounded-full ${status.bgColor} ${status.borderColor} border backdrop-blur-sm transition-all duration-300`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${status.color === 'green' ? 'bg-green-400' : status.color === 'yellow' ? 'bg-yellow-400' : status.color === 'red' ? 'bg-red-400' : 'bg-gray-400'} animate-pulse`}></div>
                  <span className={`text-sm font-medium ${status.textColor || 'text-gray-400'}`}>
                    {status.text}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Video Feed - Takes 2 columns */}
          <div className="lg:col-span-2">
            <div className="relative">
              {isLoading && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm rounded-2xl">
                  <div className="text-center">
                    <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mx-auto mb-3"></div>
                    <p className="text-lg text-slate-300">
                      {webcamLoading ? 'Initializing Camera...' : 'Loading Pose Detection Model...'}
                    </p>
                  </div>
                </div>
              )}
              {error && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm rounded-2xl">
                  <div className="text-center px-6">
                    <div className="text-5xl mb-3">⚠️</div>
                    <p className="text-lg text-red-400 font-medium">
                      {typeof error === 'string' ? error : error.message}
                    </p>
                  </div>
                </div>
              )}

              <div className={`relative rounded-2xl overflow-hidden border-2 ${status.borderColor} shadow-2xl ${status.glowColor} transition-all duration-300`}>
                <video
                  ref={videoRef}
                  className="w-full h-auto aspect-[4/3] object-cover bg-slate-900"
                  playsInline
                  muted
                />
                <PoseOverlay
                  pose={poseResult}
                  width={640}
                  height={480}
                />
              </div>
            </div>
          </div>

          {/* Stats Panel */}
          <div className="space-y-6">
            {/* Rep Counter */}
            {analysisResult && (
              <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6 shadow-xl">
                <div className="text-center">
                  <p className="text-sm font-medium text-slate-400 mb-2 uppercase tracking-wider">Valid Reps</p>
                  <div className="text-6xl font-bold bg-gradient-to-br from-blue-400 to-cyan-400 bg-clip-text text-transparent">
                    {analysisResult.validReps}
                  </div>
                  <p className="text-xs text-slate-500 mt-2">
                    Total: {analysisResult.totalReps}
                  </p>
                </div>
              </div>
            )}

            {/* Current Metrics */}
            {analysisResult && (
              <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6 shadow-xl">
                <h3 className="text-sm font-semibold text-slate-300 mb-4 uppercase tracking-wider">Current Status</h3>
                <div className="space-y-3">
                  {/* Current Phase */}
                  <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-700/30">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-medium text-slate-400">Phase</span>
                      <span className="text-lg font-bold text-white">{analysisResult.currentPhase}</span>
                    </div>
                  </div>

                  {/* Current Knee Angle */}
                  <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-700/30 hover:border-slate-600/50 transition-all">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-medium text-slate-400">Knee Angle</span>
                      <span className="text-2xl font-bold text-white">{Math.round(analysisResult.currentKneeAngle)}°</span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                        style={{ width: `${Math.min(analysisResult.currentKneeAngle / 180 * 100, 100)}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* Latest Score - if available */}
                  {analysisResult.latestEvaluation && (
                    <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-700/30 hover:border-slate-600/50 transition-all">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-medium text-slate-400">Latest Score</span>
                        <span className="text-2xl font-bold text-white">{analysisResult.latestEvaluation.overallScore}</span>
                      </div>
                      <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                          style={{ width: `${analysisResult.latestEvaluation.overallScore}%` }}
                        ></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Feedback Panel */}
            {analysisResult?.latestEvaluation && (
              <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6 shadow-xl">
                <h3 className="text-sm font-semibold text-slate-300 mb-4 uppercase tracking-wider">Feedback</h3>

                {/* Primary Feedback */}
                {analysisResult.latestEvaluation.primaryFeedback.message && (
                  <div className="mb-4 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
                    <p className="text-sm font-semibold text-blue-400">
                      {analysisResult.latestEvaluation.primaryFeedback.message}
                    </p>
                    {analysisResult.latestEvaluation.primaryFeedback.detail && (
                      <p className="text-xs text-slate-400 mt-2">
                        {analysisResult.latestEvaluation.primaryFeedback.detail}
                      </p>
                    )}
                  </div>
                )}

                {/* Positives */}
                {analysisResult.latestEvaluation.positives.length > 0 && (
                  <div className="space-y-2 mb-3">
                    {analysisResult.latestEvaluation.positives.map((positive: string, index: number) => (
                      <div
                        key={index}
                        className="flex items-start gap-3 bg-green-500/10 rounded-xl p-3 border border-green-500/20"
                      >
                        <div className="w-1.5 h-1.5 rounded-full mt-2 flex-shrink-0 bg-green-400"></div>
                        <p className="text-sm font-medium leading-relaxed text-green-400">
                          {positive}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Issues */}
                {analysisResult.latestEvaluation.issues.length > 0 && (
                  <div className="space-y-2">
                    {analysisResult.latestEvaluation.issues.slice(0, 3).map((issue, index) => (
                      <div
                        key={index}
                        className="flex items-start gap-3 bg-slate-900/50 rounded-xl p-3 border border-slate-700/30 transition-all hover:border-slate-600/50"
                      >
                        <div className={`w-1.5 h-1.5 rounded-full mt-2 flex-shrink-0 ${
                          issue.severity === 'error' ? 'bg-red-400' : 'bg-yellow-400'
                        }`}></div>
                        <p className={`text-sm font-medium leading-relaxed ${getIssueColor(issue.severity)}`}>
                          {issue.description}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 pt-4 border-t border-slate-700/30">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Keep your back straight, chest up, and knees aligned with your toes throughout the movement.
                  </p>
                </div>
              </div>
            )}

            {/* No Pose Detected State */}
            {!analysisResult && !isLoading && !error && (
              <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-8 shadow-xl text-center">
                <div className="text-5xl mb-4">👤</div>
                <h3 className="text-lg font-semibold text-slate-300 mb-2">No Pose Detected</h3>
                <p className="text-sm text-slate-500">
                  Step into view and perform a squat to get started
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
