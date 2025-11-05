import { Building2, Mail, Phone, Globe, MapPin, FileText } from 'lucide-react';
import { substituteVariables } from '@shared/variable-substitution';
import { ReportDataContext } from '@shared/report-variables';

interface ProcessedBlock {
  id: string;
  type: string;
  orderIndex: number;
  layoutZone: string;
  settings: any;
  content: any;
  processedContent?: any;
}

interface BlockPreviewProps {
  block: ProcessedBlock;
  reportData?: Partial<ReportDataContext>;
}

export function LogoBlockPreview({ block }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  // Check for logo URL in settings first, then content
  const logoUrl = settings.logoUrl || content?.logoUrl;
  
  if (!logoUrl) {
    return (
      <div 
        className="flex items-center justify-center bg-muted/30 rounded-md"
        style={{ 
          height: settings.height || '80px',
          width: settings.width || 'auto' 
        }}
      >
        <Building2 className="w-12 h-12 text-muted-foreground" />
      </div>
    );
  }
  
  return (
    <div className="flex" style={{ justifyContent: settings.alignment || 'left' }}>
      <img 
        src={logoUrl} 
        alt="Company Logo"
        style={{ 
          height: settings.height || '80px',
          width: settings.width || 'auto',
          objectFit: 'contain'
        }}
      />
    </div>
  );
}

export function TextBlockPreview({ block, reportData }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  if (!content?.text) {
    return <div className="text-muted-foreground italic">No text content</div>;
  }
  
  const getFontSize = () => {
    switch (settings.fontSize) {
      case 'small': return 'text-sm';
      case 'large': return 'text-lg';
      case 'xl': return 'text-xl';
      default: return 'text-base';
    }
  };
  
  const getAlignment = () => {
    switch (settings.alignment) {
      case 'center': return 'text-center';
      case 'right': return 'text-right';
      case 'justify': return 'text-justify';
      default: return 'text-left';
    }
  };
  
  // Sanitize HTML to only allow safe formatting tags without attributes
  const sanitizeHtml = (html: string): string => {
    // Allowlist of safe tags (without attributes)
    // 'br' tag is self-closing and used for line breaks from custom fields
    const allowedTags = ['b', 'i', 'u', 'strong', 'em', 'br'];
    
    // First, escape all HTML
    let escaped = html
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    
    // Restore img tags for expert signatures (with specific attributes for safety)
    // Only allow img tags with src, style, and alt attributes
    const imgRegex = /&lt;img\s+src=&quot;([^&]+?)&quot;\s+style=&quot;([^&]+?)&quot;\s+alt=&quot;Expert signature&quot;\s*\/&gt;/gi;
    escaped = escaped.replace(imgRegex, '<img src="$1" style="$2" alt="Expert signature" />');
    
    // Then restore only safe tags (opening and closing, without any attributes)
    allowedTags.forEach(tag => {
      // Restore opening tags (strip any attributes)
      const openRegex = new RegExp(`&lt;${tag}(?:\\s[^&]*?)?&gt;`, 'gi');
      escaped = escaped.replace(openRegex, `<${tag}>`);
      
      // Restore closing tags (only for non-self-closing tags)
      if (tag !== 'br') {
        const closeRegex = new RegExp(`&lt;/${tag}&gt;`, 'gi');
        escaped = escaped.replace(closeRegex, `</${tag}>`);
      }
    });
    
    return escaped;
  };
  
  const displayText = reportData 
    ? substituteVariables(content.text, reportData)
    : content.text;
  
  const sanitizedText = sanitizeHtml(displayText);
  
  // Convert safe [INDENT] and [HANGING] markers to HTML spans AFTER sanitization
  // This approach prevents XSS since markers are plain text that can't contain malicious code
  // Using [\s\S] to match any character including newlines
  let textWithIndents = sanitizedText
    .replace(/\[HANGING\]([\s\S]*?)\[\/HANGING\]/g, '<div class="hanging-indent">$1</div>')
    .replace(/\[INDENT3\]([\s\S]*?)\[\/INDENT3\]/g, '<span class="indent-3">$1</span>')
    .replace(/\[INDENT2\]([\s\S]*?)\[\/INDENT2\]/g, '<span class="indent-2">$1</span>')
    .replace(/\[INDENT\]([\s\S]*?)\[\/INDENT\]/g, '<span class="indent-1">$1</span>');
  
  // Remove extra newlines around hanging-indent divs to prevent extra spacing in preview
  textWithIndents = textWithIndents
    .replace(/(<\/div>)\n+(<div class="hanging-indent">)/g, '$1$2') // Remove newlines between hanging-indent divs
    .replace(/\n+(<div class="hanging-indent">)/g, '$1') // Remove newlines before first hanging-indent
    .replace(/(<\/div>)\n+$/g, '$1'); // Remove trailing newlines after last hanging-indent
  
  return (
    <div className="space-y-2">
      <style dangerouslySetInnerHTML={{ __html: `
        .indent-1 {
          display: inline-block;
          padding-left: 1rem;
        }
        .indent-2 {
          display: inline-block;
          padding-left: 2rem;
        }
        .indent-3 {
          display: inline-block;
          padding-left: 3rem;
        }
        .hanging-indent {
          display: block;
          padding-left: 1.2rem;
          text-indent: -1.2rem;
          margin-bottom: 0.2rem;
        }
      `}} />
      <div 
        className={`${getFontSize()} ${getAlignment()} ${settings.fontWeight === 'bold' ? 'font-bold' : ''} ${settings.fullWidth ? 'w-full' : ''}`}
        style={{ whiteSpace: 'pre-wrap' }}
        dangerouslySetInnerHTML={{ __html: textWithIndents }}
      />
      {settings.pageBreakAfter && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground border-t border-dashed pt-1" data-testid="indicator-pagebreak">
          <FileText className="w-3 h-3" />
          <span>Page break after this block</span>
        </div>
      )}
    </div>
  );
}

export function ReportHeaderBlockPreview({ block, reportData }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  const title = reportData && content?.title 
    ? substituteVariables(content.title, reportData)
    : content?.title;
  const reportNumber = reportData && content?.reportNumber
    ? substituteVariables(content.reportNumber, reportData)
    : content?.reportNumber;
  const reportDate = reportData && content?.reportDate
    ? substituteVariables(content.reportDate, reportData)
    : content?.reportDate;
  const projectName = reportData && content?.projectName
    ? substituteVariables(content.projectName, reportData)
    : content?.projectName;
  const inspectorName = reportData && content?.inspectorName
    ? substituteVariables(content.inspectorName, reportData)
    : content?.inspectorName;
  
  return (
    <div className="space-y-2 pb-4 border-b-2 border-border">
      {title && (
        <h1 className="text-3xl font-bold">{title}</h1>
      )}
      <div className="grid grid-cols-2 gap-2 text-sm">
        {settings.showReportNumber && reportNumber && (
          <div>
            <span className="text-muted-foreground">Report #:</span>{' '}
            <span className="font-medium">{reportNumber}</span>
          </div>
        )}
        {settings.showDate && reportDate && (
          <div>
            <span className="text-muted-foreground">Date:</span>{' '}
            <span className="font-medium">{reportDate}</span>
          </div>
        )}
        {settings.showProjectName && projectName && (
          <div>
            <span className="text-muted-foreground">Project:</span>{' '}
            <span className="font-medium">{projectName}</span>
          </div>
        )}
        {settings.showInspector && inspectorName && (
          <div>
            <span className="text-muted-foreground">Inspector:</span>{' '}
            <span className="font-medium">{inspectorName}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CompanyInfoBlockPreview({ block, reportData }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  const companyName = reportData && content?.companyName
    ? substituteVariables(content.companyName, reportData)
    : content?.companyName;
  const companyAddress = reportData && content?.companyAddress
    ? substituteVariables(content.companyAddress, reportData)
    : content?.companyAddress;
  const companyPhone = reportData && content?.companyPhone
    ? substituteVariables(content.companyPhone, reportData)
    : content?.companyPhone;
  const companyEmail = reportData && content?.companyEmail
    ? substituteVariables(content.companyEmail, reportData)
    : content?.companyEmail;
  const companyWebsite = reportData && content?.companyWebsite
    ? substituteVariables(content.companyWebsite, reportData)
    : content?.companyWebsite;
  
  return (
    <div className="space-y-2 text-sm">
      {companyName && (
        <div className="font-bold text-base">{companyName}</div>
      )}
      {settings.showAddress && companyAddress && (
        <div className="flex items-start gap-2">
          <MapPin className="w-4 h-4 mt-0.5 text-muted-foreground flex-shrink-0" />
          <span>{companyAddress}</span>
        </div>
      )}
      {settings.showPhone && companyPhone && (
        <div className="flex items-center gap-2">
          <Phone className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span>{companyPhone}</span>
        </div>
      )}
      {settings.showEmail && companyEmail && (
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span>{companyEmail}</span>
        </div>
      )}
      {settings.showWebsite && companyWebsite && (
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span>{companyWebsite}</span>
        </div>
      )}
    </div>
  );
}

export function SiteImageBlockPreview({ block, reportData }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  // Check for image URL in settings first (from V2 surveys), then content, then reportData
  const imageUrl = settings.imageUrl || content?.imageUrl || reportData?.siteImage || reportData?.globalPhotoUrl;
  
  // Backward compatible caption: prefer settings.caption, fallback to content.caption
  const caption = settings.caption || content?.caption || "";
  const showCaption = settings.showCaption !== false; // Default to true for backward compatibility
  
  if (!imageUrl) {
    return (
      <div className="flex items-center justify-center bg-muted/30 rounded-md h-48">
        <MapPin className="w-16 h-16 text-muted-foreground" />
      </div>
    );
  }
  
  // Determine size classes based on settings
  const size = settings.size || 'medium';
  const getSizeClasses = () => {
    switch (size) {
      case 'small':
        return 'max-w-sm mx-auto';
      case 'medium':
        return 'max-w-2xl mx-auto';
      case 'large':
        return 'max-w-4xl mx-auto';
      case 'full':
        return 'w-full';
      default:
        return 'max-w-2xl mx-auto';
    }
  };
  
  const showBorder = settings.showBorder ?? false;
  
  return (
    <div className="space-y-2">
      <img 
        src={imageUrl} 
        alt={caption || "Site image"}
        className={`rounded-md ${getSizeClasses()} ${showBorder ? 'border-2 border-border' : ''}`}
        style={{ 
          objectFit: 'contain',
          maxHeight: size === 'full' ? '600px' : size === 'large' ? '500px' : size === 'medium' ? '400px' : '300px',
          width: '100%'
        }}
      />
      {showCaption && caption && (
        <p className="text-sm text-muted-foreground text-center italic">
          {caption}
        </p>
      )}
      {settings.pageBreakAfter && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground border-t border-dashed pt-1" data-testid="indicator-pagebreak-image">
          <FileText className="w-3 h-3" />
          <span>Page break after this image</span>
        </div>
      )}
    </div>
  );
}

export function TitleBlockPreview({ block, reportData }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  // The text is already processed with variables if block.processedContent exists
  const text = content?.text || settings.text || "Section Title";
  const backgroundColor = settings.backgroundColor || "#1E40AF";
  const textColor = settings.textColor || "#FFFFFF";
  const fontSize = settings.fontSize || "medium";
  const padding = settings.padding || "medium";
  const textAlignment = settings.textAlignment || "left";
  
  const getFontSize = () => {
    switch (fontSize) {
      case "small":
        return "18px";
      case "medium":
        return "24px";
      case "large":
        return "32px";
      default:
        return "24px";
    }
  };
  
  const getPadding = () => {
    switch (padding) {
      case "small":
        return "12px";
      case "medium":
        return "16px";
      case "large":
        return "24px";
      default:
        return "16px";
    }
  };
  
  return (
    <div 
      style={{
        backgroundColor,
        color: textColor,
        fontSize: getFontSize(),
        padding: getPadding(),
        fontWeight: "bold",
        borderRadius: "4px",
        textAlign: textAlignment,
      }}
    >
      {text}
    </div>
  );
}

export function ContactsBlockPreview({ block, reportData }: BlockPreviewProps) {
  const settings = block.settings || {};
  
  const contacts = reportData?.contacts || [];
  
  console.log('[CONTACTS BLOCK] contacts:', contacts, 'settings:', settings);
  
  if (contacts.length === 0) {
    return <div className="text-muted-foreground italic">No contacts available</div>;
  }
  
  // Default to showing all fields if not explicitly set to false
  const showName = settings.showName !== false;
  const showRole = settings.showRole !== false;
  const showEmail = settings.showEmail !== false;
  const showPhone = settings.showPhone !== false;
  const isCompactLayout = settings.layout === 'compact';
  
  return (
    <div className="space-y-3">
      <hr className="border-t border-border" />
      <h3 className="font-bold text-lg">{settings.title || 'Contacts'}</h3>
      <div className="space-y-3">
        {contacts.map((contact: any, idx: number) => {
          // Determine language and presence text
          const language = reportData?.aiLanguage || 'nl';
          const presenceText = language === 'fr' ? 'Présent' : 'Aanwezig';
          const wasPresent = contact.wasPresent === true;
          
          if (isCompactLayout) {
            // Compact layout: truly compact with all info on same line, no boxes, no labels
            const parts = [];
            if (showName && contact.name) parts.push(contact.name);
            if (showRole && contact.role) parts.push(contact.role);
            if (showEmail && contact.email) parts.push(contact.email);
            if (showPhone && contact.phone) parts.push(contact.phone);
            if (wasPresent) parts.push(presenceText);
            
            return (
              <div key={idx} className="text-sm flex items-center gap-2">
                {wasPresent && <span className="text-green-600">✓</span>}
                <span>{parts.join(' - ')}</span>
              </div>
            );
          } else {
            // Default stacked layout
            return (
              <div key={idx} className="space-y-1 pb-2 border-b border-border last:border-0">
                <div className="flex items-center gap-2">
                  {wasPresent && <span className="text-green-600 font-bold">✓</span>}
                  {showName && contact.name && (
                    <div className="font-medium">{contact.name}</div>
                  )}
                  {wasPresent && (
                    <span className="text-sm text-green-600 font-medium ml-auto">{presenceText}</span>
                  )}
                </div>
                {showRole && contact.role && (
                  <div className="text-sm text-muted-foreground">{contact.role}</div>
                )}
                {showEmail && contact.email && (
                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="w-3 h-3 text-muted-foreground" />
                    <span>{contact.email}</span>
                  </div>
                )}
                {showPhone && contact.phone && (
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="w-3 h-3 text-muted-foreground" />
                    <span>{contact.phone}</span>
                  </div>
                )}
              </div>
            );
          }
        })}
      </div>
      <hr className="border-t border-border" />
    </div>
  );
}

export function ReportDataBlockPreview({ block, reportData }: BlockPreviewProps) {
  const settings = block.settings || {};
  
  const surveyResponses = reportData?.surveyResponses;
  
  // Check if this is a template-based survey
  const hasTemplateData = reportData?.hasTemplateData && reportData?.templateSurveyData;
  
  // Check if this is a V2 survey (has findings instead of surveyResponses)
  const isV2Survey = !surveyResponses && (reportData?.totalFindings || reportData?.violations || reportData?.goodPractices);
  
  console.log('[REPORT DATA BLOCK] reportData:', reportData, 'settings:', settings, 'isV2Survey:', isV2Survey, 'hasTemplateData:', hasTemplateData);
  
  // Handle template-based surveys first
  if (hasTemplateData && reportData?.templateSurveyData) {
    const templateSurveyData = reportData.templateSurveyData;
    
    return (
      <div className="space-y-6">
        {templateSurveyData.map((subject: any) => (
          <div key={subject.subjectId} className="space-y-4">
            {/* Subject header - bold, centered, underlined */}
            <div className="text-center my-8">
              <h2 className="text-lg font-bold underline">{subject.subjectName}</h2>
            </div>
            
            {/* Subsections */}
            {subject.subsections.map((subsection: any) => (
              <div key={subsection.subsectionId} className="space-y-3">
                {/* Subsection header */}
                <h3 className="text-base font-bold mt-6 mb-3">{subsection.subsectionName}</h3>
                
                {/* Selected texts - green boxes */}
                {subsection.selectedTexts && subsection.selectedTexts.length > 0 && (
                  <div className="space-y-2">
                    {subsection.selectedTexts.map((text: string, idx: number) => (
                      <div key={idx} className="p-2 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded text-sm">
                        {text}
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Custom violations - red boxes */}
                {subsection.customViolations && subsection.customViolations.length > 0 && (
                  <div className="space-y-2">
                    {subsection.customViolations.map((violation: any, idx: number) => (
                      <div key={idx} className="p-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded text-sm">
                        {typeof violation === 'string' ? violation : violation.text || violation.description}
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Notes */}
                {subsection.notes && (
                  <div className="text-sm whitespace-pre-wrap mb-3">
                    {subsection.notes}
                  </div>
                )}
                
                {/* Photos */}
                {subsection.photoUrls && subsection.photoUrls.length > 0 && settings.includePhotos !== false && (
                  <div className="grid grid-cols-2 gap-2">
                    {subsection.photoUrls.map((photoUrl: string, idx: number) => (
                      <img 
                        key={idx}
                        src={photoUrl} 
                        alt="Subsection photo"
                        className="w-full h-auto rounded object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }
  
  if (!surveyResponses && !isV2Survey) {
    return <div className="text-muted-foreground italic">No survey data available</div>;
  }
  
  // Handle V2 survey data
  if (isV2Survey) {
    const totalFindings = parseInt(reportData?.totalFindings || '0');
    const totalViolations = parseInt(reportData?.totalViolations || '0');
    const totalGoodPractices = parseInt(reportData?.totalGoodPractices || '0');
    
    // Get survey language for translations (default to 'nl')
    const surveyLanguage = reportData?.aiLanguage || 'nl';
    
    // Default to showing both summary and details if not explicitly set to false
    const showSummary = settings.showSummary !== false;
    const showDetails = settings.showDetails !== false;
    const displayFormat = settings.displayFormat || 'sections';
    const categoryFilter = settings.categoryFilter || '';
    
    // Parse findings data if using categoryLayout
    let findingsArray: any[] = [];
    if (displayFormat === 'categoryLayout' && reportData?.findingsData) {
      try {
        findingsArray = typeof reportData.findingsData === 'string' 
          ? JSON.parse(reportData.findingsData) 
          : reportData.findingsData;
        
        // Filter by category if specified (treat "__all__" as no filter)
        if (categoryFilter && categoryFilter !== '__all__') {
          findingsArray = findingsArray.filter(f => f.category === categoryFilter);
        }
      } catch (e) {
        console.error('Failed to parse findings data:', e);
      }
    }
    
    // Get AI intro text if available
    const showIntroText = settings.showIntroText !== false;
    const aiIntroText = reportData?.aiIntroText || '';
    
    // Category Layout - colored backgrounds with photos on the right
    if (displayFormat === 'categoryLayout') {
      if (findingsArray.length === 0) {
        return <div className="text-muted-foreground italic">No findings available for this category</div>;
      }
      
      // Group findings by category
      const findingsByCategory: Record<string, any[]> = {};
      findingsArray.forEach((finding) => {
        const category = finding.category || 'Other';
        if (!findingsByCategory[category]) {
          findingsByCategory[category] = [];
        }
        findingsByCategory[category].push(finding);
      });
      
      return (
        <div className="space-y-6">
          {/* AI-generated introduction text */}
          {showIntroText && aiIntroText && (
            <div className="p-4 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-md">
              <p className="text-sm leading-relaxed">{aiIntroText}</p>
            </div>
          )}
          
          {Object.keys(findingsByCategory).map((category) => (
            <div key={category} className="space-y-3">
              {/* Category header - bold, centered, underlined */}
              <h2 className="text-center text-lg font-bold underline my-6">
                {category}
              </h2>
              
              {/* Findings for this category */}
              {findingsByCategory[category].map((finding, idx) => {
                const isPositive = finding.isPositive === true;
                const bgColor = isPositive ? 'bg-green-50 dark:bg-green-950/20' : 'bg-red-50 dark:bg-red-950/20';
                const borderColor = isPositive ? 'border-green-200 dark:border-green-800' : 'border-red-200 dark:border-red-800';
                
                return (
                  <div key={idx} className={`flex gap-4 p-4 rounded-md border ${bgColor} ${borderColor}`}>
                    <div className="flex-1 space-y-2">
                      <p className="text-sm leading-relaxed">{finding.description}</p>
                      {finding.solution && (
                        <p className="text-sm text-blue-600 dark:text-blue-400 leading-relaxed">
                          <strong>{surveyLanguage === 'nl' ? 'Oplossing:' : 'Solution:'}</strong> {finding.solution}
                        </p>
                      )}
                    </div>
                    {finding.photoUrl && settings.includePhotos !== false && (
                      <div className="flex-shrink-0 w-48">
                        <img 
                          src={finding.photoUrl} 
                          alt="Finding photo"
                          className="w-full h-auto rounded-md object-cover"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      );
    }
    
    // Default layout (sections/detailed)
    return (
      <div className="space-y-4">
        <h3 className="font-bold text-lg">{settings.title || 'Survey Results'}</h3>
        
        {/* AI-generated introduction text */}
        {showIntroText && aiIntroText && (
          <div className="p-4 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-md">
            <p className="text-sm leading-relaxed">{aiIntroText}</p>
          </div>
        )}
        
        {showSummary && (
          <div className="grid grid-cols-3 gap-4 p-4 bg-muted/30 rounded-md">
            <div className="text-center">
              <div className="text-2xl font-bold">{totalFindings}</div>
              <div className="text-sm text-muted-foreground">Total Findings</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-600">{totalViolations}</div>
              <div className="text-sm text-muted-foreground">Violations</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{totalGoodPractices}</div>
              <div className="text-sm text-muted-foreground">Good Practices</div>
            </div>
          </div>
        )}
        
        {showDetails && (
          <div className="space-y-3">
            {totalViolations > 0 && (
              <div>
                <h4 className="font-semibold text-red-600 mb-2">Safety Violations</h4>
                <div className="text-sm whitespace-pre-wrap pl-2 border-l-2 border-red-600">
                  {reportData?.violations || 'No violations recorded'}
                </div>
              </div>
            )}
            
            {totalGoodPractices > 0 && (
              <div>
                <h4 className="font-semibold text-green-600 mb-2">Good Practices</h4>
                <div className="text-sm whitespace-pre-wrap pl-2 border-l-2 border-green-600">
                  {reportData?.goodPractices || 'No good practices recorded'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
  
  // Handle legacy survey data (template-based)
  if (!surveyResponses || !surveyResponses.subjects || surveyResponses.subjects.length === 0) {
    return <div className="text-muted-foreground italic">No survey data available</div>;
  }
  
  // Calculate metrics from survey data
  const totalSubsections = surveyResponses.subjects.reduce(
    (sum, subject) => sum + subject.subsections.length, 
    0
  );
  const completedSubsections = surveyResponses.subjects.reduce(
    (sum, subject) => sum + subject.subsections.filter(s => s.status && s.status !== 'neutral').length, 
    0
  );
  
  // Calculate overall score from selected texts weights (if available)
  const totalWeight = surveyResponses.subjects.reduce(
    (sum, subject) => sum + subject.subsections.reduce(
      (subSum, subsection) => subSum + subsection.selectedTexts.reduce(
        (textSum, text) => textSum + (parseFloat(text.weight) || 0),
        0
      ),
      0
    ),
    0
  );
  const overallScore = totalSubsections > 0 ? Math.round((totalWeight / totalSubsections) * 10) / 10 : 0;
  const isValidScore = !isNaN(overallScore) && isFinite(overallScore);
  
  return (
    <div className="space-y-4">
      <h3 className="font-bold text-lg">{settings.title || 'Survey Results'}</h3>
      
      {settings.showSummary && (
        <div className={`grid ${isValidScore ? 'grid-cols-3' : 'grid-cols-2'} gap-4 p-4 bg-muted/30 rounded-md`}>
          {isValidScore && (
            <div className="text-center">
              <div className="text-2xl font-bold">{overallScore}</div>
              <div className="text-sm text-muted-foreground">Overall Score</div>
            </div>
          )}
          <div className="text-center">
            <div className="text-2xl font-bold">{completedSubsections}</div>
            <div className="text-sm text-muted-foreground">Completed</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{totalSubsections}</div>
            <div className="text-sm text-muted-foreground">Total Sections</div>
          </div>
        </div>
      )}
      
      {settings.includeDetails && surveyResponses.subjects && (
        <div className="space-y-4">
          {surveyResponses.subjects.map((subject, idx) => (
            <div key={subject.id || idx} className="space-y-2">
              <div className="font-bold text-base">
                {subject.name}
              </div>
              {subject.subsections?.map((subsection, subIdx) => (
                <div key={subsection.id || subIdx} className="ml-4 space-y-1 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{subsection.name}</span>
                    {subsection.status && (
                      <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {subsection.status}
                      </span>
                    )}
                  </div>
                  {subsection.selectedTexts && subsection.selectedTexts.length > 0 && (
                    <ul className="ml-4 list-disc text-muted-foreground space-y-0.5">
                      {subsection.selectedTexts.map((text, textIdx) => (
                        <li key={text.id || textIdx}>{text.text}</li>
                      ))}
                    </ul>
                  )}
                  {subsection.notes && (
                    <div className="ml-4 text-muted-foreground italic text-xs">
                      Note: {subsection.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BlockPreview({ block, reportData }: BlockPreviewProps) {
  switch (block.type) {
    case 'logo':
      return <LogoBlockPreview block={block} reportData={reportData} />;
    case 'text':
      return <TextBlockPreview block={block} reportData={reportData} />;
    case 'reportHeader':
      return <ReportHeaderBlockPreview block={block} reportData={reportData} />;
    case 'companyInfo':
      return <CompanyInfoBlockPreview block={block} reportData={reportData} />;
    case 'titleBlock':
      return <TitleBlockPreview block={block} reportData={reportData} />;
    case 'siteImage':
      return <SiteImageBlockPreview block={block} reportData={reportData} />;
    case 'contacts':
      return <ContactsBlockPreview block={block} reportData={reportData} />;
    case 'reportData':
      return <ReportDataBlockPreview block={block} reportData={reportData} />;
    default:
      return (
        <div className="text-muted-foreground italic">
          Unknown block type: {block.type}
        </div>
      );
  }
}
