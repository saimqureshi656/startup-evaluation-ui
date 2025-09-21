import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, Rocket, BarChart3, Building2, Calendar, DollarSign, Briefcase, MessageSquare, Download, Loader2, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const StartupEvaluationSystem = () => {
  const [currentStep, setCurrentStep] = useState('loading');
  const [isLoading, setIsLoading] = useState(false);
  const [startupInfo, setStartupInfo] = useState({
    name: '',
    industry: '',
    pitch: '',
    founded_year: '',
    funding: ''
  });
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [evaluation, setEvaluation] = useState(null);
  const resultsRef = useRef(null);
  const loadingRef = useRef(null);
  const [progress, setProgress] = useState(0);
  
  const API_BASE_URL = "http://52.4.244.178:8000";

  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentStep('input');
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  // Progress animation for loading
  useEffect(() => {
    if (currentStep === 'loading') {
      const interval = setInterval(() => {
        setProgress(prev => (prev + 10) % 100);
      }, 200);
      return () => clearInterval(interval);
    }
  }, [currentStep]);

  const parseEvaluation = (text) => {
    const metrics = [];
    let overall = '';
    const lines = text.split('\n');
    let i = 0;
    while (i < lines.length) {
      let line = lines[i].trim();
      if (!line) {
        i++;
        continue;
      }
      if (line.startsWith('Overall Assessment:')) {
        overall = lines.slice(i).join('\n').trim();
        break;
      }
      if (line.startsWith('**')) {
        const nameMatch = /\*\*(.+?)\*\*(:)?\s*(.*)/.exec(line);
        if (nameMatch) {
          const name = nameMatch[1].trim();
          let rest = nameMatch[3].trim();
          let score = null;
          let description = '';
          if (rest) {
            const scoreMatch = /(\d+(?:\.\d+)?)(\/10)?\s*[—-]\s*(.+)/.exec(rest);
            if (scoreMatch) {
              score = parseFloat(scoreMatch[1]);
              description = scoreMatch[3].trim();
            }
          }
          i++; // Move to next line
          if (score === null && i < lines.length) {
            const scoreLine = lines[i].trim();
            const scoreMatch = /(\d+(?:\.\d+)?)(\/10)?\s*(\S.*)?/.exec(scoreLine);
            if (scoreMatch) {
              score = parseFloat(scoreMatch[1]);
              const descStart = scoreMatch[3] ? scoreMatch[3].trim() : '';
              description = descStart;
              i++; // Move after score line
            }
          }
          if (score !== null) {
            while (i < lines.length && lines[i].trim() && !lines[i].trim().startsWith('**') && !lines[i].trim().startsWith('Overall')) {
              if (description) description += ' ';
              description += lines[i].trim();
              i++;
            }
            metrics.push({ name, score, description: description.trim() });
          }
          continue;
        }
      }
      // For numbered
      const match = /(\d+\.\s*)?(.+?):\s*(\d+(?:\.\d+)?)\/10\s*[—-]\s*(.+)/.exec(line);
      if (match) {
        const name = match[2].trim();
        const score = parseFloat(match[3]);
        let description = match[4].trim();
        i++;
        while (i < lines.length && lines[i].trim() && !lines[i].trim().startsWith('**') && !lines[i].trim().startsWith('Overall') && !/^\d+\./.test(lines[i].trim())) {
          description += ' ' + lines[i].trim();
          i++;
        }
        metrics.push({ name, score, description });
        continue;
      }
      i++;
    }
    return { metrics, overall };
  };

  const handleStartupSubmit = async () => {
    if (!startupInfo.name.trim() || !startupInfo.industry.trim() || !startupInfo.pitch.trim() || 
        !startupInfo.founded_year.trim() || !startupInfo.funding.trim()) {
      alert('Please fill in all required fields!');
      return;
    }
    if (startupInfo.pitch.length < 20) {
      alert('Please provide a more detailed pitch (at least 20 characters)');
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/generate-questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...startupInfo, enhance_with_groq: true }),
      });
      if (response.ok) {
        const result = await response.json();
        setQuestions(result.questions);
        setAnswers(new Array(result.questions.length).fill(''));
        setCurrentStep('questions');
      } else {
        alert('Error generating questions.');
      }
    } catch {
      alert('Network error.');
    }
    setIsLoading(false);
  };

  const handleAnswerChange = (index, value) => {
    const newAnswers = [...answers];
    newAnswers[index] = value;
    setAnswers(newAnswers);
  };

  const handleQuestionsSubmit = async () => {
    if (answers.some(answer => !answer.trim())) {
      alert('Please answer all questions.');
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/evaluate-startup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startup: startupInfo,
          questions: questions,
          answers: answers,
          enhance_with_groq: true
        }),
      });
      if (response.ok) {
        const result = await response.json();
        setEvaluation(result);
        setCurrentStep('results');
      } else {
        alert('Error generating evaluation.');
      }
    } catch {
      alert('Network error.');
    }
    setIsLoading(false);
  };

  const downloadPDF = async () => {
    const element = resultsRef.current;
    if (!element) return;
    
    try {
      // Capture the element
      const canvas = await html2canvas(element, { 
        scale: 2,
        useCORS: true,
        backgroundColor: '#F8F9FA',
        width: element.scrollWidth,
        height: element.scrollHeight,
        logging: false,
        allowTaint: true,
        removeContainer: true
      });
      
      const imgData = canvas.toDataURL('image/png', 1.0);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pdfWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      // Add first page
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;
      
      // Add subsequent pages
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }
      
      // Add footer to all pages
      const pageCount = pdf.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);
        pdf.setFontSize(8);
        pdf.setTextColor(128, 128, 128);
        pdf.text('Generated by AI Powered Startup Evaluator - Created by Final Year CS Students', 
                 pdfWidth / 2, pdfHeight - 10, { align: 'center' });
      }
      
      pdf.save(`${startupInfo.name}_evaluation_${new Date().toISOString().slice(0,10)}.pdf`);
    } catch (error) {
      console.error('PDF generation error:', error);
      alert('PDF download failed. Try TXT download instead.');
    }
  };

  const downloadTXT = () => {
    let content = `AI Powered Startup Evaluator\n\n`;
    content += `Startup Details:\n`;
    content += `Name: ${startupInfo.name}\n`;
    content += `Industry: ${startupInfo.industry}\n`;
    content += `Pitch: ${startupInfo.pitch}\n`;
    content += `Founded Year: ${startupInfo.founded_year}\n`;
    content += `Funding: ${startupInfo.funding}\n\n`;
    content += `Questions and Answers:\n`;
    questions.forEach((q, i) => {
      content += `Q${i+1}: ${q}\n`;
      content += `A${i+1}: ${answers[i]}\n\n`;
    });
    content += `Evaluation:\n${evaluation.evaluation}`;
    const element = document.createElement('a');
    element.href = URL.createObjectURL(new Blob([content], {type: 'text/plain'}));
    element.download = `${startupInfo.name}_full_eval.txt`;
    element.click();
  };

  const getScoreColor = (score) => {
    if (score >= 8) return 'text-green-600 bg-green-50 border-green-200';
    if (score >= 6) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  const resetSystem = () => {
    setCurrentStep('input');
    setStartupInfo({ name: '', industry: '', pitch: '', founded_year: '', funding: '' });
    setQuestions([]);
    setAnswers([]);
    setEvaluation(null);
  };

  if (currentStep === 'loading') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F8F9FA] via-[#F0F4F1] to-[#E8F0E8] flex items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="bubble bubble1"></div>
          <div className="bubble bubble2"></div>
          <div className="bubble bubble3"></div>
          <div className="bubble bubble4"></div>
          <div className="bubble bubble5"></div>
          <div className="bubble bubble6"></div>
          <div className="bubble bubble7"></div>
          <div className="bubble bubble8"></div>
          <div className="bubble bubble9"></div>
          <div className="bubble bubble10"></div>
          <div className="bubble bubble11"></div>
          <div className="bubble bubble12"></div>
          <div className="bubble bubble13"></div>
          <div className="bubble bubble14"></div>
          <div className="bubble bubble15"></div>
        </div>
        <div className="text-center space-y-8 z-10">
          <div className="relative">
            {/* Single container for perfect alignment */}
            <div className="relative w-24 h-24 mx-auto">
              {/* Background circle */}
              <div className="absolute inset-0 w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-[#F8F9FA] via-[#F0F4F1] to-[#E8F0E8] border-2 border-olive/20 shadow-lg flex items-center justify-center">
                {/* Rocket icon - perfectly centered */}
                <Rocket className="w-8 h-8 text-olive z-10" />
              </div>
              
              {/* Loading rings - perfectly centered around the background circle */}
              <svg className="w-24 h-24 absolute inset-0 mx-auto" viewBox="0 0 100 100">
                {/* Outer loading ring - light olive */}
                <circle 
                  cx="50" 
                  cy="50" 
                  r="42" 
                  stroke="#8B9A46" 
                  strokeWidth="3" 
                  fill="none"
                  className="transform -rotate-90 origin-center"
                  strokeDasharray={`${2 * Math.PI * 42} ${2 * Math.PI * 42}`}
                  strokeDashoffset={`${(1 - progress / 100) * 2 * Math.PI * 42}`}
                  strokeLinecap="round"
                  opacity="0.8"
                />
                {/* Inner loading ring - dark olive */}
                <circle 
                  cx="50" 
                  cy="50" 
                  r="42" 
                  stroke="#556B2F" 
                  strokeWidth="2" 
                  fill="none"
                  className="transform -rotate-90 origin-center"
                  strokeDasharray={`${2 * Math.PI * 42} ${2 * Math.PI * 42}`}
                  strokeDashoffset={`${(1 - progress / 100) * 2 * Math.PI * 42}`}
                  strokeLinecap="round"
                />
              </svg>
              
              {/* Glow effect behind everything */}
              <div className="absolute inset-0 w-28 h-28 mx-auto rounded-full bg-gradient-to-r from-olive/10 to-transparent opacity-50 blur-xl -z-10"></div>
            </div>
          </div>
          <div className="space-y-4">
            <h1 className="text-4xl font-bold text-gray-800">AI Powered Startup Evaluator</h1>
            <div className="flex items-center justify-center space-x-2 text-olive">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Initializing AI Models...</span>
            </div>
            <div className="w-24 bg-olive/10 rounded-full h-2 mx-auto overflow-hidden">
              <div 
                className="bg-gradient-to-r from-olive to-green-600 h-2 rounded-full transition-all duration-300 ease-out"
                style={{width: `${progress}%`}}
              ></div>
            </div>
          </div>
        </div>
        <style jsx>{`
          .bubble { 
            position: absolute; 
            border-radius: 50%; 
            animation: float 20s infinite ease-in-out; 
            backdrop-filter: blur(10px);
          }
          .bubble1 { 
            width: 120px; height: 120px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.15), rgba(139, 172, 75, 0.08)); 
            bottom: -120px; left: 10%; 
            animation-duration: 15s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.1);
          }
          .bubble2 { 
            width: 180px; height: 180px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.12), rgba(139, 172, 75, 0.06)); 
            bottom: -180px; left: 40%; 
            animation-duration: 18s; 
            animation-delay: 2s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.08);
          }
          .bubble3 { 
            width: 100px; height: 100px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.18), rgba(139, 172, 75, 0.10)); 
            bottom: -100px; left: 70%; 
            animation-duration: 20s; 
            animation-delay: 4s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.12);
          }
          .bubble4 { 
            width: 80px; height: 80px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.10), rgba(139, 172, 75, 0.05)); 
            bottom: -80px; right: 20%; 
            animation-duration: 16s; 
            animation-delay: 1s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.06);
          }
          .bubble5 { 
            width: 140px; height: 140px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.14), rgba(139, 172, 75, 0.07)); 
            bottom: -140px; left: 80%; 
            animation-duration: 19s; 
            animation-delay: 3s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.09);
          }
          .bubble6 { 
            width: 60px; height: 60px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.20), rgba(139, 172, 75, 0.12)); 
            bottom: -60px; left: 5%; 
            animation-duration: 14s; 
            animation-delay: 5s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.15);
          }
          .bubble7 { 
            width: 90px; height: 90px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.16), rgba(139, 172, 75, 0.09)); 
            bottom: -90px; left: 25%; 
            animation-duration: 22s; 
            animation-delay: 0s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.11);
          }
          .bubble8 { 
            width: 110px; height: 110px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.13), rgba(139, 172, 75, 0.07)); 
            bottom: -110px; left: 55%; 
            animation-duration: 17s; 
            animation-delay: 6s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.1);
          }
          .bubble9 { 
            width: 70px; height: 70px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.19), rgba(139, 172, 75, 0.11)); 
            bottom: -70px; left: 85%; 
            animation-duration: 21s; 
            animation-delay: 7s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.13);
          }
          .bubble10 { 
            width: 130px; height: 130px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.11), rgba(139, 172, 75, 0.06)); 
            bottom: -130px; right: 10%; 
            animation-duration: 16s; 
            animation-delay: 3s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.07);
          }
          .bubble11 { 
            width: 50px; height: 50px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.22), rgba(139, 172, 75, 0.14)); 
            bottom: -50px; left: 15%; 
            animation-duration: 13s; 
            animation-delay: 8s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.16);
          }
          .bubble12 { 
            width: 160px; height: 160px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.17), rgba(139, 172, 75, 0.10)); 
            bottom: -160px; left: 60%; 
            animation-duration: 19s; 
            animation-delay: 4s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.12);
          }
          .bubble13 { 
            width: 75px; height: 75px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.14), rgba(139, 172, 75, 0.07)); 
            bottom: -75px; left: 30%; 
            animation-duration: 23s; 
            animation-delay: 9s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.09);
          }
          .bubble14 { 
            width: 95px; height: 95px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.18), rgba(139, 172, 75, 0.10)); 
            bottom: -95px; right: 30%; 
            animation-duration: 12s; 
            animation-delay: 1s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.12);
          }
          .bubble15 { 
            width: 55px; height: 55px; 
            background: linear-gradient(135deg, rgba(85, 107, 47, 0.16), rgba(139, 172, 75, 0.09)); 
            bottom: -55px; left: 75%; 
            animation-duration: 25s; 
            animation-delay: 11s; 
            box-shadow: 0 8px 32px rgba(85, 107, 47, 0.11);
          }
          @keyframes float { 
            0% { transform: translateY(100vh) translateX(0px) rotate(0deg); } 
            10% { transform: translateY(90vh) translateX(20px) rotate(36deg); }
            20% { transform: translateY(80vh) translateX(-15px) rotate(72deg); }
            30% { transform: translateY(70vh) translateX(30px) rotate(108deg); }
            40% { transform: translateY(60vh) translateX(-25px) rotate(144deg); }
            50% { transform: translateY(50vh) translateX(40px) rotate(180deg); }
            60% { transform: translateY(40vh) translateX(-35px) rotate(216deg); }
            70% { transform: translateY(30vh) translateX(45px) rotate(252deg); }
            80% { transform: translateY(20vh) translateX(-40px) rotate(288deg); }
            90% { transform: translateY(10vh) translateX(50px) rotate(324deg); }
            100% { transform: translateY(-10vh) translateX(0px) rotate(360deg); } 
          }
          @keyframes spin-slow {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          .animate-spin-slow {
            animation: spin-slow 2s linear infinite;
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8F9FA] via-[#F0F4F1] to-[#E8F0E8] relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="bubble bubble1"></div>
        <div className="bubble bubble2"></div>
        <div className="bubble bubble3"></div>
        <div className="bubble bubble4"></div>
        <div className="bubble bubble5"></div>
        <div className="bubble bubble6"></div>
        <div className="bubble bubble7"></div>
        <div className="bubble bubble8"></div>
        <div className="bubble bubble9"></div>
        <div className="bubble bubble10"></div>
        <div className="bubble bubble11"></div>
        <div className="bubble bubble12"></div>
        <div className="bubble bubble13"></div>
        <div className="bubble bubble14"></div>
        <div className="bubble bubble15"></div>
      </div>
      
      <div className="bg-white/80 backdrop-blur-sm shadow-sm border-b border-olive/20">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2">
              <div className="w-10 h-10 bg-olive rounded-lg flex items-center justify-center">
                <Rocket className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-2xl font-bold text-gray-900">AI Powered Startup Evaluator</h1>
            </div>
            <div className="flex-1 flex justify-center">
              <div className="flex items-center space-x-4 text-olive">
                <div className={`flex items-center space-x-2 ${currentStep === 'input' ? 'text-olive' : currentStep === 'questions' || currentStep === 'results' ? 'text-green-600' : 'text-gray-400'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center bg-olive/10 border-2 ${currentStep === 'input' ? 'border-olive' : 'border-gray-300'}`}>
                    <Building2 className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-medium">Startup Info</span>
                </div>
                <ChevronRight className="w-5 h-5" />
                <div className={`flex items-center space-x-2 ${currentStep === 'questions' ? 'text-olive' : currentStep === 'results' ? 'text-green-600' : 'text-gray-400'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center bg-olive/10 border-2 ${currentStep === 'questions' ? 'border-olive' : 'border-gray-300'}`}>
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-medium">Answer Questions</span>
                </div>
                <ChevronRight className="w-5 h-5" />
                <div className={`flex items-center space-x-2 ${currentStep === 'results' ? 'text-olive' : 'text-gray-400'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center bg-olive/10 border-2 ${currentStep === 'results' ? 'border-olive' : 'border-gray-300'}`}>
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-medium">Evaluation Results</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8 sm:px-6 lg:px-8 z-10 relative">
        {currentStep === 'input' && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-olive/20 overflow-hidden">
            <div className="bg-olive px-6 py-4">
              <h2 className="text-xl font-semibold text-white">Startup Details</h2>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <label className="text-sm font-medium text-gray-700 flex space-x-2 mb-2">
                    <Building2 className="w-4 h-4 text-olive"/> 
                    <span>Startup Name *</span>
                  </label>
                  <input 
                    type="text" 
                    value={startupInfo.name} 
                    onChange={(e) => setStartupInfo({...startupInfo, name: e.target.value})}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-olive/30 focus:border-olive transition-all duration-200 bg-white/80" 
                    placeholder="e.g., TechFlow AI"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 flex space-x-2 mb-2">
                    <Briefcase className="w-4 h-4 text-olive"/> 
                    <span>Industry *</span>
                  </label>
                  <input 
                    type="text" 
                    value={startupInfo.industry} 
                    onChange={(e) => setStartupInfo({...startupInfo, industry: e.target.value})}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-olive/30 focus:border-olive transition-all duration-200 bg-white/80" 
                    placeholder="e.g., FinTech"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 flex space-x-2 mb-2">
                  <MessageSquare className="w-4 h-4 text-olive"/> 
                  <span>Pitch *</span>
                </label>
                <textarea 
                  value={startupInfo.pitch} 
                  onChange={(e) => setStartupInfo({...startupInfo, pitch: e.target.value})} 
                  rows="5" 
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-olive/30 focus:border-olive transition-all duration-200 bg-white/80 resize-vertical" 
                  placeholder="Describe your startup..."
                />
              </div>
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <label className="text-sm font-medium text-gray-700 flex space-x-2 mb-2">
                    <Calendar className="w-4 h-4 text-olive"/> 
                    <span>Founded Year *</span>
                  </label>
                  <input 
                    type="text" 
                    value={startupInfo.founded_year} 
                    onChange={(e) => setStartupInfo({...startupInfo, founded_year: e.target.value})}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-olive/30 focus:border-olive transition-all duration-200 bg-white/80" 
                    placeholder="e.g., 2023"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 flex space-x-2 mb-2">
                    <DollarSign className="w-4 h-4 text-olive"/> 
                    <span>Funding *</span>
                  </label>
                  <input 
                    type="text" 
                    value={startupInfo.funding} 
                    onChange={(e) => setStartupInfo({...startupInfo, funding: e.target.value})}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-olive/30 focus:border-olive transition-all duration-200 bg-white/80" 
                    placeholder="e.g., Seed"
                  />
                </div>
              </div>
              <button 
                onClick={handleStartupSubmit} 
                disabled={isLoading} 
                className="w-full bg-olive text-white py-4 rounded-xl flex justify-center space-x-2 font-semibold shadow-lg hover:shadow-xl transition-all duration-200 transform hover:-translate-y-0.5 disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin"/>
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Rocket className="w-5 h-5"/>
                    <span>Generate Questions</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {currentStep === 'questions' && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-olive/20 overflow-hidden">
            <div className="bg-olive px-6 py-4">
              <h2 className="text-xl font-semibold text-white">Answer Questions</h2>
            </div>
            <div className="p-6 space-y-8">
              {questions.map((question, index) => (
                <div key={index} className="space-y-3">
                  <div className="flex space-x-3 items-start">
                    <div className="w-6 h-6 bg-olive rounded-full flex justify-center items-center text-white font-semibold text-xs shadow-md mt-1 flex-shrink-0">
                      {index + 1}
                    </div>
                    <h3 className="font-medium text-gray-900 text-lg leading-relaxed flex-1">{question}</h3>
                  </div>
                  <textarea 
                    value={answers[index] || ''} 
                    onChange={(e) => handleAnswerChange(index, e.target.value)} 
                    rows="4" 
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-olive/30 focus:border-olive transition-all duration-200 bg-white/80 resize-vertical font-medium text-gray-800" 
                    placeholder="Detailed answer..."
                  />
                </div>
              ))}
              <button 
                onClick={handleQuestionsSubmit} 
                disabled={isLoading} 
                className="w-full bg-olive text-white py-4 rounded-xl flex justify-center space-x-2 font-semibold shadow-lg hover:shadow-xl transition-all duration-200 transform hover:-translate-y-0.5 disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin"/>
                    <span>Evaluating...</span>
                  </>
                ) : (
                  <>
                    <BarChart3 className="w-5 h-5"/>
                    <span>Generate Evaluation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {currentStep === 'results' && evaluation && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-olive/20 overflow-hidden" ref={resultsRef}>
            <div className="bg-olive px-6 py-4 flex justify-between items-center">
              <h2 className="text-xl font-semibold text-white">Evaluation Results</h2>
              <div className="flex space-x-3">
                <button 
                  onClick={downloadTXT} 
                  className="bg-white/20 text-white px-4 py-2 rounded-lg flex space-x-2 hover:bg-white/30 transition-colors"
                >
                  <Download className="w-4 h-4"/>
                  <span>TXT</span>
                </button>
                <button 
                  onClick={downloadPDF} 
                  className="bg-white/20 text-white px-4 py-2 rounded-lg flex space-x-2 hover:bg-white/30 transition-colors"
                >
                  <FileText className="w-4 h-4"/>
                  <span>PDF</span>
                </button>
                <button 
                  onClick={resetSystem} 
                  className="bg-white/20 text-white px-4 py-2 rounded-lg hover:bg-white/30 transition-colors"
                >
                  New Evaluation
                </button>
              </div>
            </div>
            <div className="p-6 space-y-8">
              <div className="text-center space-y-4 border-b border-olive/20 pb-6">
                <div className="flex items-center justify-center space-x-2">
                  <div className="w-10 h-10 bg-olive rounded-lg flex items-center justify-center">
                    <Rocket className="w-6 h-6 text-white" />
                  </div>
                  <h1 className="text-2xl font-bold text-gray-900">AI Powered Startup Evaluator</h1>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex space-x-2 items-center">
                  <Building2 className="w-5 h-5 text-olive"/>
                  <span>Startup Details</span>
                </h3>
                <div className="bg-olive/5 rounded-xl p-4 grid md:grid-cols-2 gap-4 text-sm border border-olive/10">
                  <div className="font-semibold text-gray-800"><span className="text-olive font-bold">Name:</span> {startupInfo.name}</div>
                  <div className="font-semibold text-gray-800"><span className="text-olive font-bold">Industry:</span> {startupInfo.industry}</div>
                  <div className="font-semibold text-gray-800 col-span-2"><span className="text-olive font-bold">Pitch:</span> {startupInfo.pitch}</div>
                  <div className="font-semibold text-gray-800"><span className="text-olive font-bold">Founded:</span> {startupInfo.founded_year}</div>
                  <div className="font-semibold text-gray-800"><span className="text-olive font-bold">Funding:</span> {startupInfo.funding}</div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex space-x-2 items-center">
                  <MessageSquare className="w-5 h-5 text-olive"/>
                  <span>Questions and Answers</span>
                </h3>
                <div className="space-y-6 bg-olive/5 rounded-xl p-4 border border-olive/10">
                  {questions.map((question, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex space-x-3 items-start">
                        <div className="w-6 h-6 bg-olive rounded-full flex justify-center items-center text-white font-semibold text-xs shadow-md mt-1 flex-shrink-0">
                          {index + 1}
                        </div>
                        <h4 className="font-medium text-gray-900 text-base leading-relaxed flex-1">{question}</h4>
                      </div>
                      <p className="text-sm text-gray-700 bg-white/80 rounded-lg p-4 border border-olive/10 text-justify">{answers[index]}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex space-x-2 items-center">
                  <BarChart3 className="w-5 h-5 text-olive"/>
                  <span>Detailed Metrics</span>
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full bg-white rounded-xl shadow-sm border border-olive/20">
                    <thead>
                      <tr className="bg-olive/10">
                        <th className="border border-olive/20 text-left py-4 px-6 font-semibold text-gray-700 rounded-tl-xl">No.</th>
                        <th className="border border-olive/20 text-left py-4 px-6 font-semibold text-gray-700">Metric</th>
                        <th className="border border-olive/20 text-center py-4 px-6 font-semibold text-gray-700 w-24 rounded-tr-xl">Score</th>
                        <th className="border border-olive/20 text-left py-4 px-6 font-semibold text-gray-700">Analysis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parseEvaluation(evaluation.evaluation).metrics.map((metric, index) => (
                        <tr key={index} className={`transition-all duration-200 hover:bg-olive/5 ${index !== parseEvaluation(evaluation.evaluation).metrics.length - 1 ? 'border-b border-olive/20' : ''}`}>
                          <td className="border border-olive/20 py-4 px-6 font-mono text-olive font-semibold">{index + 1}</td>
                          <td className="border border-olive/20 py-4 px-6 font-medium text-gray-900 font-inter">{metric.name}</td>
                          <td className="border border-olive/20 py-4 px-6 text-center">
                            <span className={`inline-flex items-center justify-center w-14 h-14 rounded-full font-bold font-mono text-sm shadow-md border-2 ${getScoreColor(metric.score)}`}>
                              {metric.score}
                            </span>
                          </td>
                          <td className="border border-olive/20 py-4 px-6 text-sm text-gray-700 font-inter leading-relaxed pr-4 text-justify">{metric.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex space-x-2 items-center">
                  <BarChart3 className="w-5 h-5 text-olive"/>
                  <span>Overall Assessment</span>
                </h3>
                <div className="bg-olive/5 rounded-xl p-6 border-2 border-olive/20 shadow-inner max-h-96 overflow-y-auto">
                  <div className="prose prose-sm max-w-none">
                    <p className="text-gray-800 font-inter leading-relaxed text-base whitespace-pre-wrap text-justify">{parseEvaluation(evaluation.evaluation).overall}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      
      <footer className="text-center py-6 text-xs text-gray-500 bg-white/50 backdrop-blur-sm border-t border-olive/10">Created by Final Year CS Students-Saim Qureshi, Annas Khalid, Zawiyar Manzil</footer>
      
      <style jsx global>{`
        :root { --olive: #556B2F; }
        .bg-olive { background-color: var(--olive); }
        .text-olive { color: var(--olive); }
        .border-olive { border-color: var(--olive); }
        .focus\\:ring-olive { --tw-ring-color: var(--olive); }
        .font-inter {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        .font-mono {
          font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, monospace;
        }
        .text-justify {
          text-align: justify;
        }
      `}</style>
      
      <style jsx>{`
        .bubble { 
          position: fixed; 
          border-radius: 50%; 
          animation: float 20s infinite ease-in-out; 
          backdrop-filter: blur(10px);
          z-index: 0;
        }
        .bubble1 { 
          width: 120px; height: 120px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.15), rgba(139, 172, 75, 0.08)); 
          left: 10%; 
          animation-duration: 15s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.1);
        }
        .bubble2 { 
          width: 180px; height: 180px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.12), rgba(139, 172, 75, 0.06)); 
          left: 40%; 
          animation-duration: 18s; 
          animation-delay: 2s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.08);
        }
        .bubble3 { 
          width: 100px; height: 100px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.18), rgba(139, 172, 75, 0.10)); 
          left: 70%; 
          animation-duration: 20s; 
          animation-delay: 4s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.12);
        }
        .bubble4 { 
          width: 80px; height: 80px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.10), rgba(139, 172, 75, 0.05)); 
          right: 20%; 
          animation-duration: 16s; 
          animation-delay: 1s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.06);
        }
        .bubble5 { 
          width: 140px; height: 140px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.14), rgba(139, 172, 75, 0.07)); 
          left: 80%; 
          animation-duration: 19s; 
          animation-delay: 3s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.09);
        }
        .bubble6 { 
          width: 60px; height: 60px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.20), rgba(139, 172, 75, 0.12)); 
          left: 5%; 
          animation-duration: 14s; 
          animation-delay: 5s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.15);
        }
        .bubble7 { 
          width: 90px; height: 90px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.16), rgba(139, 172, 75, 0.09)); 
          left: 25%; 
          animation-duration: 22s; 
          animation-delay: 0s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.11);
        }
        .bubble8 { 
          width: 110px; height: 110px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.13), rgba(139, 172, 75, 0.07)); 
          left: 55%; 
          animation-duration: 17s; 
          animation-delay: 6s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.1);
        }
        .bubble9 { 
          width: 70px; height: 70px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.19), rgba(139, 172, 75, 0.11)); 
          left: 85%; 
          animation-duration: 21s; 
          animation-delay: 7s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.13);
        }
        .bubble10 { 
          width: 130px; height: 130px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.11), rgba(139, 172, 75, 0.06)); 
          right: 10%; 
          animation-duration: 16s; 
          animation-delay: 3s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.07);
        }
        .bubble11 { 
          width: 50px; height: 50px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.22), rgba(139, 172, 75, 0.14)); 
          left: 15%; 
          animation-duration: 13s; 
          animation-delay: 8s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.16);
        }
        .bubble12 { 
          width: 160px; height: 160px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.17), rgba(139, 172, 75, 0.10)); 
          left: 60%; 
          animation-duration: 19s; 
          animation-delay: 4s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.12);
        }
        .bubble13 { 
          width: 75px; height: 75px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.14), rgba(139, 172, 75, 0.07)); 
          left: 30%; 
          animation-duration: 23s; 
          animation-delay: 9s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.09);
        }
        .bubble14 { 
          width: 95px; height: 95px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.18), rgba(139, 172, 75, 0.10)); 
          right: 30%; 
          animation-duration: 12s; 
          animation-delay: 1s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.12);
        }
        .bubble15 { 
          width: 55px; height: 55px; 
          background: linear-gradient(135deg, rgba(85, 107, 47, 0.16), rgba(139, 172, 75, 0.09)); 
          left: 75%; 
          animation-duration: 25s; 
          animation-delay: 11s; 
          box-shadow: 0 8px 32px rgba(85, 107, 47, 0.11);
        }
        @keyframes float { 
          0% { transform: translateY(100vh) translateX(0px) rotate(0deg); } 
          10% { transform: translateY(90vh) translateX(20px) rotate(36deg); }
          20% { transform: translateY(80vh) translateX(-15px) rotate(72deg); }
          30% { transform: translateY(70vh) translateX(30px) rotate(108deg); }
          40% { transform: translateY(60vh) translateX(-25px) rotate(144deg); }
          50% { transform: translateY(50vh) translateX(40px) rotate(180deg); }
          60% { transform: translateY(40vh) translateX(-35px) rotate(216deg); }
          70% { transform: translateY(30vh) translateX(45px) rotate(252deg); }
          80% { transform: translateY(20vh) translateX(-40px) rotate(288deg); }
          90% { transform: translateY(10vh) translateX(50px) rotate(324deg); }
          100% { transform: translateY(-10vh) translateX(0px) rotate(360deg); } 
        }
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 2s linear infinite;
        }
      `}</style>
    </div>
  );
};

export default StartupEvaluationSystem;