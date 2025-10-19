import { Building2, Mail, Phone, Globe, MapPin } from 'lucide-react';

interface ProcessedBlock {
  id: string;
  type: string;
  orderIndex: number;
  layoutZone: string;
  settings: any;
  content: any;
  processedContent?: any;
}

interface ReportData {
  contacts?: Array<{
    name: string;
    role?: string;
    email?: string;
    phone?: string;
  }>;
  surveyData?: any;
  overallScore?: number;
  completedSubsections?: number;
  totalSubsections?: number;
  [key: string]: any;
}

interface BlockPreviewProps {
  block: ProcessedBlock;
  reportData?: ReportData;
}

export function LogoBlockPreview({ block }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  if (!content?.logoUrl) {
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
        src={content.logoUrl} 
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

export function TextBlockPreview({ block }: BlockPreviewProps) {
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
      default: return 'text-left';
    }
  };
  
  return (
    <div 
      className={`${getFontSize()} ${getAlignment()} ${settings.bold ? 'font-bold' : ''}`}
      style={{ whiteSpace: 'pre-wrap' }}
    >
      {content.text}
    </div>
  );
}

export function ReportHeaderBlockPreview({ block }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  return (
    <div className="space-y-2 pb-4 border-b-2 border-border">
      {content?.title && (
        <h1 className="text-3xl font-bold">{content.title}</h1>
      )}
      <div className="grid grid-cols-2 gap-2 text-sm">
        {settings.showReportNumber && content?.reportNumber && (
          <div>
            <span className="text-muted-foreground">Report #:</span>{' '}
            <span className="font-medium">{content.reportNumber}</span>
          </div>
        )}
        {settings.showDate && content?.reportDate && (
          <div>
            <span className="text-muted-foreground">Date:</span>{' '}
            <span className="font-medium">{content.reportDate}</span>
          </div>
        )}
        {settings.showProjectName && content?.projectName && (
          <div>
            <span className="text-muted-foreground">Project:</span>{' '}
            <span className="font-medium">{content.projectName}</span>
          </div>
        )}
        {settings.showInspector && content?.inspectorName && (
          <div>
            <span className="text-muted-foreground">Inspector:</span>{' '}
            <span className="font-medium">{content.inspectorName}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CompanyInfoBlockPreview({ block }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  return (
    <div className="space-y-2 text-sm">
      {content?.companyName && (
        <div className="font-bold text-base">{content.companyName}</div>
      )}
      {settings.showAddress && content?.companyAddress && (
        <div className="flex items-start gap-2">
          <MapPin className="w-4 h-4 mt-0.5 text-muted-foreground flex-shrink-0" />
          <span>{content.companyAddress}</span>
        </div>
      )}
      {settings.showPhone && content?.companyPhone && (
        <div className="flex items-center gap-2">
          <Phone className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span>{content.companyPhone}</span>
        </div>
      )}
      {settings.showEmail && content?.companyEmail && (
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span>{content.companyEmail}</span>
        </div>
      )}
      {settings.showWebsite && content?.companyWebsite && (
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span>{content.companyWebsite}</span>
        </div>
      )}
    </div>
  );
}

export function SiteImageBlockPreview({ block }: BlockPreviewProps) {
  const content = block.processedContent || block.content;
  const settings = block.settings || {};
  
  if (!content?.imageUrl) {
    return (
      <div className="flex items-center justify-center bg-muted/30 rounded-md h-48">
        <MapPin className="w-16 h-16 text-muted-foreground" />
      </div>
    );
  }
  
  return (
    <div className="space-y-2">
      <img 
        src={content.imageUrl} 
        alt={content.caption || "Site image"}
        className="w-full rounded-md"
        style={{ 
          maxHeight: settings.maxHeight || '400px',
          objectFit: 'cover'
        }}
      />
      {settings.showCaption && content.caption && (
        <p className="text-sm text-muted-foreground text-center italic">
          {content.caption}
        </p>
      )}
    </div>
  );
}

export function ContactsBlockPreview({ block, reportData }: BlockPreviewProps) {
  const settings = block.settings || {};
  
  const contacts = reportData?.contacts || [];
  
  if (contacts.length === 0) {
    return <div className="text-muted-foreground italic">No contacts available</div>;
  }
  
  return (
    <div className="space-y-3">
      <h3 className="font-bold text-lg">{settings.title || 'Contacts'}</h3>
      <div className="space-y-3">
        {contacts.map((contact: any, idx: number) => (
          <div key={idx} className="space-y-1 pb-2 border-b border-border last:border-0">
            <div className="font-medium">{contact.name}</div>
            {settings.showRole && contact.role && (
              <div className="text-sm text-muted-foreground">{contact.role}</div>
            )}
            {settings.showEmail && contact.email && (
              <div className="flex items-center gap-2 text-sm">
                <Mail className="w-3 h-3 text-muted-foreground" />
                <span>{contact.email}</span>
              </div>
            )}
            {settings.showPhone && contact.phone && (
              <div className="flex items-center gap-2 text-sm">
                <Phone className="w-3 h-3 text-muted-foreground" />
                <span>{contact.phone}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportDataBlockPreview({ block, reportData }: BlockPreviewProps) {
  const settings = block.settings || {};
  
  const surveyData = reportData?.surveyData;
  
  if (!surveyData) {
    return <div className="text-muted-foreground italic">No survey data available</div>;
  }
  
  return (
    <div className="space-y-4">
      <h3 className="font-bold text-lg">{settings.title || 'Survey Results'}</h3>
      
      {settings.showSummary && (
        <div className="grid grid-cols-3 gap-4 p-4 bg-muted/30 rounded-md">
          <div className="text-center">
            <div className="text-2xl font-bold">{reportData?.overallScore || 0}%</div>
            <div className="text-sm text-muted-foreground">Overall Score</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{reportData?.completedSubsections || 0}</div>
            <div className="text-sm text-muted-foreground">Completed</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{reportData?.totalSubsections || 0}</div>
            <div className="text-sm text-muted-foreground">Total Sections</div>
          </div>
        </div>
      )}
      
      {settings.includeDetails && surveyData.subjects && (
        <div className="space-y-4">
          {surveyData.subjects.map((subject: any, idx: number) => (
            <div key={idx} className="space-y-2">
              <div className="flex items-center justify-between font-bold">
                <span>{subject.name}</span>
                <span className="text-primary">{subject.score}%</span>
              </div>
              {subject.subsections?.map((subsection: any, subIdx: number) => (
                <div key={subIdx} className="ml-4 space-y-1 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{subsection.name}</span>
                    <span className="text-muted-foreground">{subsection.score}%</span>
                  </div>
                  {subsection.selectedTexts && subsection.selectedTexts.length > 0 && (
                    <ul className="ml-4 list-disc text-muted-foreground">
                      {subsection.selectedTexts.map((text: string, textIdx: number) => (
                        <li key={textIdx}>{text}</li>
                      ))}
                    </ul>
                  )}
                  {subsection.notes && (
                    <div className="ml-4 text-muted-foreground italic">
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
