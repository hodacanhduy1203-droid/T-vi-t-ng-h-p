import React, { useState, useEffect, useRef } from 'react';
import { Feather, Book, Sparkles, ScrollText, Download, FileText, FileDown, Share2, ImagePlus, X } from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

// A parsing utility to analyze and structure the text automatically
const parseTuViText = (rawText: string) => {
  if (!rawText.trim()) return [];

  const tuViHeaders = [
    "đánh giá tổng quan", "tổng quan lá số", "tổng quan", 
    "tổng kết cung mệnh", "tổng kết", "lời khuyên", "đánh giá",
    "cung mệnh & tam hợp mệnh", "cung mệnh", "cung phụ mẫu", "cung phúc đức", "cung điền trạch", "cung quan lộc", 
    "cung nô bộc", "cung giao hữu", "cung thiên di", "cung tật ách", "cung tài bạch", 
    "cung tử tức", "cung phu thê & gia thế người phối ngẫu", "cung phu thê", "cung huynh đệ", "cung thân", "cung thê", "cung bào"
  ].sort((a, b) => b.length - a.length);

  let processedText = rawText;
  
  // Remove unwanted section title
  processedText = processedText.replace(/PHÂN TÍCH CHI TIẾT( HAI MẶT)?:?/gi, "");
  
  // Connect lines starting with ampersand to the previous line
  processedText = processedText.replace(/\r?\n\s*&/g, " &");

  // Connect up dangling numbers to the next line to keep them on the same line
  processedText = processedText.replace(/^(\s*\d+[.)])\s*\n+/gm, "$1 ");

  // Only break on bullets that are not generic hyphens, or hyphens that follow a dot/colon
  processedText = processedText.replace(/\s+([•+*])\s+/g, "\n$1 ");
  processedText = processedText.replace(/([.:!?;]\s+)([-])\s+/g, "$1\n$2 ");

  processedText = processedText.replace(/(?<!\d)([.?/!]\s+)(?=(\d+[.)]\s*)?(?:CUNG |ĐÁNH GIÁ|TỔNG QUAN|LỜI KHUYÊN|TỔNG KẾT))/gi, "$1\n\n");
  processedText = processedText.replace(/(\s+)(?=\d+[.)]\s*(?:CUNG |ĐÁNH GIÁ|TỔNG QUAN|LỜI KHUYÊN|TỔNG KẾT))/gi, "\n\n");

    // Add new lines before numbered items in the text
    processedText = processedText.replace(/([:;.?/!]\s+)(?=\d+[.)]\s+[\p{Lu}ĐÁÀẢÃẠÂẤẦẨẪẬĂẮẰẲẴẶÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ])/gu, "$1\n\n");

  const blocks = processedText.split(/\n\s*\n/);
  
  return blocks.flatMap((block, index) => {
    const lines = block.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) return null;

    const isPoetry = lines.length > 1 && lines.every(line => line.length < 60) && !lines.some(line => /^[-*+•]\s/.test(line));
    if (isPoetry) {
      return [{ id: `block-${index}`, type: 'poetry', lines }];
    }

    const parsedChunks: any[] = [];
    
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        let matched = false;

        for (const kw of tuViHeaders) {
            const parenRegex = new RegExp(`^(\\d+[.)]\\s*)?(${kw})\\s*(\\([^)]+\\))(?:\\s*[:\\-.]\\s*|\\s+)?(.*)`, "i");
            const parenMatch = line.match(parenRegex);
            if (parenMatch) {
                const numPrefix = parenMatch[1] || '';
                const contentStr = parenMatch[4] ? parenMatch[4].trim() : '';
                if (contentStr) {
                    parsedChunks.push({ type: 'paragraph', content: `${numPrefix}${parenMatch[2]} ${parenMatch[3]}`.toUpperCase() + ": " + contentStr });
                } else {
                    parsedChunks.push({ type: 'section-heading', content: `${numPrefix}${parenMatch[2]} ${parenMatch[3]}`.toUpperCase() });
                }
                matched = true;
                break;
            }

            const exactRegex = new RegExp(`^(\\d+[.)]\\s*)?(${kw})\\s*[:\\-.]?\\s*$`, "i");
            const exactMatch = line.match(exactRegex);
            if (exactMatch) {
                const numPrefix = exactMatch[1] || '';
                parsedChunks.push({ type: 'section-heading', content: `${numPrefix}${exactMatch[2]}`.toUpperCase() });
                matched = true;
                break;
            }

            let inlineRegex;
            if (kw.includes(' ')) {
                inlineRegex = new RegExp(`^(\\d+[.)]\\s*)?(${kw})(?:\\s*[:\\-.]\\s*|\\s+)(.+)`, "i");
            } else {
                inlineRegex = new RegExp(`^(\\d+[.)]\\s*)?(${kw})(?:\\s*[:\\-.]\\s*)(.+)`, "i");
            }

            const inlineMatch = line.match(inlineRegex);
            if (inlineMatch) {
                const numPrefix = inlineMatch[1] || '';
                parsedChunks.push({ type: 'paragraph', content: `${numPrefix}${inlineMatch[2]}`.toUpperCase() + ": " + inlineMatch[3].trim() });
                matched = true;
                break;
            }
        }

        if (!matched) {
            if (/^[-*+•]\s+/.test(line)) {
                parsedChunks.push({ type: 'list-item', content: line.replace(/^[-*+•]\s+/, '') });
                matched = true;
            } else {
                const capsMatch = line.match(/^(\d+[.)]\s*)?([\p{Lu}\s]{5,})(?:[:\-]|\s+(?=\p{L}))/u);
                if (capsMatch && capsMatch[2].trim().length > 3) {
                    const numPrefix = capsMatch[1] || '';
                    const headingStr = capsMatch[2].trim();
                    const remainder = line.substring(line.indexOf(headingStr) + headingStr.length).replace(/^[\s:\-.]+/, '').trim();
                
                    if (remainder) {
                        parsedChunks.push({ type: 'paragraph', content: `${numPrefix}${headingStr}`.toUpperCase() + ": " + remainder });
                    } else {
                        parsedChunks.push({ type: 'section-heading', content: `${numPrefix}${headingStr}`.toUpperCase() });
                    }
                } else {
                    parsedChunks.push({ type: 'paragraph', content: line });
                }
            }
        }
    }

    let finalItems: any[] = [];
    let currentPara: string[] = [];
    let currentList: string[] = [];
    
    const flushPara = () => {
        if (currentPara.length > 0) {
            finalItems.push({ id: `block-${index}-p-${finalItems.length}`, type: 'paragraph', content: currentPara.join(' ') });
            currentPara = [];
        }
    };
    const flushList = () => {
        if (currentList.length > 0) {
            finalItems.push({ id: `block-${index}-l-${finalItems.length}`, type: 'list', items: currentList });
            currentList = [];
        }
    };

    for (let chunk of parsedChunks) {
        if (chunk.type === 'paragraph') {
            flushList();
            currentPara.push(chunk.content);
        } else if (chunk.type === 'list-item') {
            flushPara();
            currentList.push(chunk.content);
        } else {
            flushPara();
            flushList();
            finalItems.push({ id: `block-${index}-${finalItems.length}`, type: chunk.type, content: chunk.content });
        }
    }
    flushPara();
    flushList();

    if (finalItems.length === 1 && finalItems[0].type === 'paragraph' && finalItems[0].content.length < 60 && !/[.!?]$/.test(finalItems[0].content)) {
        finalItems[0].type = 'heading';
    }

    return finalItems;
  }).filter(Boolean);
};

const FormattedParagraph: React.FC<{ content: string }> = ({ content }) => {
    // Split into smaller paragraphs by sentences to make text less dense
    const sentences = content.split(/([.!?]\s+)(?=[\p{Lu}ĐÁÀẢÃẠÂẤẦẨẪẬĂẮẰẲẴẶÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ]|\d+[.)])/u);
    
    const combinedSentences: string[] = [];
    for (let i = 0; i < sentences.length; i += 2) {
        combinedSentences.push(sentences[i] + (sentences[i+1] || ""));
    }

    const paragraphs: string[] = [];
    let currentPara = "";
    for (const sentence of combinedSentences) {
        // Break paragraph immediately if it's a new sub-topic or numbered item
        const isNewTopic = /^(?:Người phối ngẫu|Người này|Chính tinh|Phụ\/Sát tinh|Hội chiếu|Tuần\/Triệt|&|Đặc điểm|Tính cách|Sự nghiệp|Tài lộc|Tình duyên|Lưu ý|Mệnh lý|Vận hạn|Bản cung|Giới hạn|\d+[.)])/i.test(sentence);
        
        if (isNewTopic && currentPara) {
            paragraphs.push(currentPara.trim());
            currentPara = sentence;
        } else if (currentPara.length + sentence.length > 250) { 
            paragraphs.push(currentPara.trim());
            currentPara = sentence;
        } else {
            currentPara += currentPara ? " " + sentence.trim() : sentence.trim();
        }
    }
    if (currentPara) paragraphs.push(currentPara.trim());

    const formatBold = (text: string) => {
        // Find short bold prefix phrases ending in colon
        const tokenRegex = /(^|[\n.!?]\s+|\s)([\p{L}\p{N}\s&/+\-(),.]{2,80}:)/gu;
        
        let lastIndex = 0;
        const elements = [];
        let match;
        
        const reg = new RegExp(tokenRegex);
        while ((match = reg.exec(text)) !== null) {
            const prefix = match[1];
            const boldPart = match[2];
            const matchIndex = match.index;
            
            if (matchIndex > lastIndex) {
                 elements.push(<span key={lastIndex}>{text.substring(lastIndex, matchIndex)}</span>);
            }
            if (prefix) {
                elements.push(<span key={matchIndex + '_prefix'}>{prefix}</span>);
            }
            
            elements.push(<strong key={matchIndex + '_bold'} className="font-bold text-black">{boldPart}</strong>)
            
            lastIndex = matchIndex + match[0].length;
        }
        
        if (lastIndex < text.length) {
            elements.push(<span key={lastIndex}>{text.substring(lastIndex)}</span>);
        }
        
        return elements.length > 0 ? <>{elements}</> : text;
    };

    return (
        <div className="space-y-4 w-full text-justify text-[#2c1810] leading-[1.8] md:leading-[2] text-xs md:text-sm print:text-lg print:leading-[2.2] tracking-[0.02em] md:tracking-[0.05em]">
            {paragraphs.map((p, i) => (
                <p key={i} className="indent-4 md:indent-8">
                    {formatBold(p)}
                </p>
            ))}
        </div>
    );
};


export default function App() {
  const [text, setText] = useState(() => {
    return localStorage.getItem('tuvi-note') || 
      "Ghi Chú Tử Vi\n\nBạn hãy nhập văn bản vào đây, hệ thống sẽ tự động phân tích và căn chỉnh.\n\nĐoạn văn dài sẽ được tự động dàn đều hai bên. Với phong cách truyền thống, chữ cái đầu tiên sẽ được nhấn mạnh.\n\nTây Nam Môn\n- Sao Thái Bạch chiếu mệnh\n- Gia đạo bình an\n\nTrăm năm trong cõi người ta\nChữ tài chữ mệnh khéo là ghét nhau\nTrải qua một cuộc bể dâu\nNhững điều trông thấy mà đau đớn lòng.";
  });

  const [fullName, setFullName] = useState(() => localStorage.getItem('tuvi-fullname') || "");
  const [birthInfo, setBirthInfo] = useState(() => localStorage.getItem('tuvi-birthinfo') || "");
  const [chartImage, setChartImage] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setChartImage(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    localStorage.setItem('tuvi-note', text);
  }, [text]);

  useEffect(() => {
    localStorage.setItem('tuvi-fullname', fullName);
  }, [fullName]);

  useEffect(() => {
    localStorage.setItem('tuvi-birthinfo', birthInfo);
  }, [birthInfo]);

  const parsedBlocks = parseTuViText(text);

  const handleExportWord = () => {
    // Basic export HTML to DOC functionality using Microsoft Office schemas.
    const preHtml = `
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
    <meta charset='utf-8'>
    <title>Chấm Tử Vi</title>
    <style>
        body { font-family: "Times New Roman", serif; font-size: 14pt; color: #2c1810; }
        h1, h2, h3, h4 { color: #c0392b; text-align: center; }
        .font-bold { font-weight: bold; }
        .italic { font-style: italic; }
        .text-center { text-align: center; }
        .text-justify { text-align: justify; }
        p { text-indent: 1.5rem; line-height: 1.6; margin-bottom: 0.5rem; }
        ul { line-height: 1.6; }
    </style>
</head>
<body>
`;
    let wordBody = `<h1 style="text-transform: uppercase;">TỬ VI CAO CẤP</h1>`;
    if (fullName) wordBody += `<h3 style="color: #2c1810;">Họ và tên: ${fullName}</h3>`;
    if (birthInfo) wordBody += `<h3 style="color: #2c1810; font-style: italic;">Sinh năm: ${birthInfo}</h3>`;
    if (chartImage) wordBody += `<div style="text-align: center;"><img src="${chartImage}" style="max-width: 100%; height: auto;" /></div>`;
    wordBody += `<br/>`;

    parsedBlocks.forEach(block => {
        if (block.type === 'section-heading') {
            wordBody += `<br/><h3 style="color: #c0392b; text-transform: uppercase;">${block.content}</h3>`;
        } else if (block.type === 'heading') {
            wordBody += `<h2 style="color: #2c1810; font-style: italic; text-align: center; text-transform: uppercase;">${block.content}</h2>`;
        } else if (block.type === 'poetry') {
            wordBody += `<div style="text-align: center; font-style: italic; margin-bottom: 1rem;">`;
            block.lines.forEach((line: string) => {
                wordBody += `<div>${line}</div>`;
            });
            wordBody += `</div>`;
        } else if (block.type === 'list') {
            wordBody += `<ul>`;
            block.items.forEach((item: string) => {
                wordBody += `<li>${item}</li>`;
            });
            wordBody += `</ul>`;
        } else {
            let pText = block.content;
            pText = pText.replace(/(^|[\n.!?]\s+|\s)([\p{L}\p{N}\s&/+\-(),.]{2,80}:)/gu, "$1<strong style='color: #c0392b;'>$2</strong>");
            wordBody += `<p style="text-align: justify; text-indent: 2rem;">${pText}</p>`;
        }
    });

    const postHtml = "</body></html>";
    const finalHtml = preHtml + wordBody + postHtml;
    
    const blob = new Blob(['\\ufeff', finalHtml], { type: 'application/msword' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'LuanGiaiTuVi.doc';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  };

  const handleExportPDF = async () => {
    try {
      setIsSharing(true);
      const outputContainer = document.getElementById('tuvi-content-to-capture');
      if (!outputContainer) return;
      
      const canvas = await html2canvas(outputContainer, { scale: 2, useCORS: true, backgroundColor: '#fffcf8' });
      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      
      // Tính toán kích thước PDF dựa trên kích thước Pixel bằng cách cho 1px = 0.264583 mm
      const pdfWidth = canvas.width * 0.264583 / 2;
      const pdfHeight = canvas.height * 0.264583 / 2;
      
      const pdf = new jsPDF({
        orientation: pdfWidth > pdfHeight ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pdfWidth, pdfHeight]
      });
      
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      pdf.save('TuViCaoCap.pdf');
    } catch (e) {
      console.error(e);
      alert('Đã xảy ra lỗi khi tạo PDF.');
    } finally {
      setIsSharing(false);
    }
  };

  const [isSharing, setIsSharing] = useState(false);

  const handleShare = async () => {
    try {
      setIsSharing(true);
      const outputContainer = document.getElementById('tuvi-content-to-capture');
      if (!outputContainer) return;
      
      const canvas = await html2canvas(outputContainer, { scale: 2, useCORS: true, backgroundColor: '#fffcf8' });
      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      
      const pdfWidth = canvas.width * 0.264583 / 2;
      const pdfHeight = canvas.height * 0.264583 / 2;
      const pdf = new jsPDF({
        orientation: pdfWidth > pdfHeight ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pdfWidth, pdfHeight]
      });
      
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      const blob = pdf.output('blob');
      const file = new File([blob], 'TuViCaoCap.pdf', { type: 'application/pdf' });
      
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Tử Vi Cao Cấp',
          text: 'Chia sẻ luận giải tử vi.',
          files: [file]
        });
      } else {
        alert('Trình duyệt hoặc thiết bị của bạn không hỗ trợ chia sẻ trực tiếp file này. File PDF sẽ được tải về tự động.');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'TuViCaoCap.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      console.error(e);
      alert('Đã xảy ra lỗi khi chia sẻ.');
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4ece1] text-[#2c1810] font-serif flex flex-col md:flex-row overflow-hidden selection:bg-[#c0392b] selection:text-white relative md:p-12 gap-0 md:gap-16" style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
      {/* Background Decor Elements */}
      <div className="absolute inset-0 opacity-5 pointer-events-none">
        <div className="w-full h-full bg-[radial-gradient(#8b4513_1px,transparent_1px)] [background-size:20px_20px]"></div>
      </div>

      {/* Main Left - Input Panel */}
      <aside className="w-full md:w-1/3 flex flex-col shadow-sm border border-[#8b4513]/20 bg-[#fffcf8] z-10 h-1/3 md:h-full transition-all print:hidden">
        <header className="p-6 border-b border-[#8b4513]/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ScrollText className="w-6 h-6 text-[#c0392b]" />
            <h1 className="text-xl tracking-[0.2em] font-bold text-[#c0392b] uppercase">Thư Các</h1>
          </div>
        </header>

        <div className="flex-1 p-6 flex flex-col relative group">
          <textarea
            className="flex-1 w-full h-full bg-transparent border border-[#8b4513]/30 p-6 focus:outline-none focus:border-[#c0392b] resize-none leading-relaxed text-[#2c1810] placeholder-[#2c1810]/40 z-10"
            placeholder="Viết tâm ý của bạn vào đây..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck="false"
          />
          <div className="absolute bottom-10 right-10">
            <div className="w-10 h-10 rounded-full border border-[#c0392b] flex items-center justify-center text-[#c0392b] hover:bg-[#c0392b] hover:text-white transition-colors cursor-pointer opacity-0 group-focus-within:opacity-100">
              <Feather className="w-4 h-4" />
            </div>
          </div>
        </div>
        
        <footer className="p-4 border-t border-[#8b4513]/10 text-xs text-[#2c1810]/70 flex items-center justify-between tracking-widest uppercase">
          <span className="opacity-50">{text.length} ký tự</span>
          <div className="flex gap-4">
            <button onClick={handleShare} disabled={isSharing} className="flex items-center gap-1.5 hover:text-[#c0392b] transition-colors disabled:opacity-50">
              <Share2 className="w-4 h-4" /> {isSharing ? 'ĐANG XỬ LÝ...' : 'CHIA SẺ'}
            </button>
            <button onClick={handleExportPDF} disabled={isSharing} className="flex items-center gap-1.5 hover:text-[#c0392b] transition-colors disabled:opacity-50">
              <FileDown className="w-4 h-4" /> PDF
            </button>
            <button onClick={handleExportWord} className="flex items-center gap-1.5 hover:text-[#c0392b] transition-colors"><FileText className="w-4 h-4" /> WORD</button>
          </div>
        </footer>
      </aside>

      {/* Main Right - Output Scroll */}
      <main className="w-full md:w-2/3 flex-1 flex flex-col h-2/3 md:h-full overflow-y-auto relative z-10 custom-scrollbar bg-[#fffcf8] border-[8px] md:border-[12px] border-white shadow-2xl">
        
        {/* Rendered Scroll Container */}
        <div id="tuvi-content-to-capture" className="max-w-5xl w-full mx-auto p-1 md:p-6 min-h-full flex flex-col bg-[#fffcf8]">
          
          <div className="relative flex-1 p-3 md:p-8 mb-12 flex flex-col items-center">
            
            {/* Corner traditional marks */}
            <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-[#c0392b]/30"></div>
            <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-[#c0392b]/30"></div>
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-[#c0392b]/30"></div>
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-[#c0392b]/30"></div>

            {/* Red Seal/Chop Emblem */}
            <div className="border-2 border-[#c0392b] flex items-center justify-center text-[#c0392b] font-bold text-xl md:text-2xl mb-8 rotate-1">
              <div className="border border-[#c0392b] py-2 px-4 m-1 flex items-center justify-center leading-tight text-center tracking-widest">
                TỬ VI<br/>CAO CẤP
              </div>
            </div>

            <div className="w-full max-w-md mx-auto mb-12 flex flex-col gap-4 text-sm md:text-base print:text-xl text-[#2c1810]">
              <div className="flex items-end border-b border-dashed border-[#8b4513]/40 pb-1">
                <span className="font-bold mr-3 whitespace-nowrap">Họ và tên:</span>
                <input 
                  type="text" 
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="bg-transparent outline-none flex-1 italic text-center font-bold text-[#c0392b] print:placeholder-transparent"
                  placeholder="Nhập họ và tên..."
                  spellCheck="false"
                />
              </div>
              <div className="flex items-end border-b border-dashed border-[#8b4513]/40 pb-1">
                <span className="font-bold mr-3 whitespace-nowrap">Sinh năm:</span>
                <input 
                  type="text" 
                  value={birthInfo}
                  onChange={(e) => setBirthInfo(e.target.value)}
                  className="bg-transparent outline-none flex-1 italic text-center print:placeholder-transparent"
                  placeholder="Nhập năm, tháng, ngày, giờ sinh..."
                  spellCheck="false"
                />
              </div>

              {chartImage ? (
                <div className="relative w-full mt-6 group flex justify-center">
                  <img src={chartImage} alt="Lá số tử vi" className="max-w-full h-auto border border-[#8b4513]/20 shadow-sm" style={{ maxHeight: '800px' }} />
                  <button 
                    onClick={() => setChartImage(null)}
                    className="absolute top-2 right-2 bg-white/80 p-1.5 rounded-full text-red-500 hover:bg-white hover:text-red-700 opacity-0 group-hover:opacity-100 transition-opacity print:hidden"
                    title="Xóa ảnh"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <div className="w-full mt-6 flex justify-center print:hidden">
                  <label className="cursor-pointer flex items-center justify-center gap-2 border-2 border-dashed border-[#8b4513]/30 px-6 py-4 rounded-lg hover:bg-[#8b4513]/5 hover:border-[#c0392b]/50 transition-colors text-[#2c1810]/60 w-full">
                    <ImagePlus className="w-5 h-5" />
                    <span className="text-sm font-medium tracking-wide">TẢI TRUYỀN ẢNH LÁ SỐ (Tùy chọn)</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                </div>
              )}
            </div>

            <div className="relative z-10 tuvi-dropcap space-y-4 flex flex-col items-center w-full">
              
              {parsedBlocks.length === 0 ? (
                <div className="text-center opacity-30 italic mt-8 select-none">
                  <Sparkles className="w-8 h-8 mx-auto mb-4" />
                  Ghi chú chưa có nội dung...
                </div>
              ) : null}

              {parsedBlocks.map((block: any, idx) => {
                if (block.type === 'section-heading') {
                  return (
                    <div key={block.id} className="w-full text-left font-bold text-[#c0392b] text-sm md:text-base print:text-xl uppercase mt-2">
                      {block.content}
                    </div>
                  );
                }

                if (block.type === 'heading') {
                  return (
                    <h2 key={block.id} className="text-base md:text-lg print:text-2xl font-bold italic mb-0 opacity-80 tracking-widest uppercase text-center w-full mt-2">
                      {block.content}
                    </h2>
                  );
                }

                if (block.type === 'poetry') {
                  return (
                    <div key={block.id} className="text-center italic text-[#2c1810]/90 leading-8 md:leading-9 text-xs md:text-sm print:text-lg w-full mt-0">
                      {block.lines.map((line: string, i: number) => (
                        <div key={i}>{line}</div>
                      ))}
                      <div className="flex justify-center mt-3 opacity-30 text-[#c0392b]">
                        ❂
                      </div>
                    </div>
                  );
                }

                if (block.type === 'list') {
                  return (
                    <ul key={block.id} className="w-full text-[#2c1810]/90 leading-loose text-xs md:text-sm print:text-lg print:leading-[2.2] space-y-1 mt-0">
                      {block.items.map((item: string, i: number) => (
                        <li key={i} className="flex pl-2 md:pl-6">
                          <span className="text-[#c0392b] mr-3 select-none">✦</span>
                          <span className="flex-1 text-justify">{item}</span>
                        </li>
                      ))}
                    </ul>
                  );
                }

                return (
                  <FormattedParagraph key={block.id} content={block.content} />
                );
              })}

            </div>
          </div>
        </div>

        {/* Vertical Aesthetic Bar */}
        <div className="fixed right-12 top-1/2 -translate-y-1/2 flex-col gap-4 items-center opacity-20 hidden lg:flex pointer-events-none">
          <span className="[writing-mode:vertical-rl] text-[10px] tracking-[0.4em] uppercase">Khai Tâm Trí - Định An Thân</span>
          <div className="w-px h-24 bg-[#2c1810]"></div>
        </div>
      </main>
    </div>
  );
}
