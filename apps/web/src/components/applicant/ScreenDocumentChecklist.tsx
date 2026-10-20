import React from 'react';
import {
  CreditCard,
  FileBadge,
  ClipboardCheck,
  Files,
  FileCheck2,
  Receipt,
  ScanFace,
  ChevronRight,
} from 'lucide-react';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/Button';

export interface DocumentItem {
  id: string;
  title: string;
  status: 'not_started' | 'needs_fix' | 'uploaded' | 'cleared' | 'in_review';
  iconType: string;
}

interface ScreenDocumentChecklistProps {
  onSelectDocument?: (docId: string) => void;
  onPrimaryAction?: () => void;
  applicantName?: string;
  plateNumber?: string;
  documents?: DocumentItem[];
}

const DEFAULT_DOCUMENTS: DocumentItem[] = [
  {
    id: 'drivers_licence',
    title: "Driver’s licence",
    status: 'not_started',
    iconType: 'credit_card',
  },
  {
    id: 'hackney_permit',
    title: 'Hackney permit',
    status: 'needs_fix',
    iconType: 'file_badge',
  },
  {
    id: 'vio_certificate',
    title: 'VIO inspection certificate',
    status: 'not_started',
    iconType: 'clipboard_check',
  },
  {
    id: 'vehicle_papers',
    title: 'Vehicle papers',
    status: 'uploaded',
    iconType: 'files',
  },
  {
    id: 'proof_of_ownership',
    title: 'Proof of ownership',
    status: 'uploaded',
    iconType: 'file_check',
  },
  {
    id: 'receipt',
    title: 'A recent receipt',
    status: 'uploaded',
    iconType: 'receipt',
  },
  {
    id: 'selfie',
    title: 'A selfie',
    status: 'not_started',
    iconType: 'scan_face',
  },
];

export const ScreenDocumentChecklist: React.FC<ScreenDocumentChecklistProps> = ({
  onSelectDocument,
  onPrimaryAction,
  applicantName = 'Adaeze Okafor',
  plateNumber = 'ABC-123DE',
  documents = DEFAULT_DOCUMENTS,
}) => {
  const completedCount = documents.filter((d) => d.status === 'uploaded' || d.status === 'cleared').length;
  const totalCount = documents.length;

  const renderIcon = (type: string, status: string) => {
    const iconClass = 'w-5 h-5';
    let containerBg = 'bg-[#F1F5F9] text-[#64748B]';

    if (status === 'uploaded' || status === 'cleared') {
      containerBg = 'bg-[#ECFDF5] text-[#065F46]';
    } else if (status === 'needs_fix') {
      containerBg = 'bg-[#FEF3C7] text-[#92400E]';
    }

    let Icon = CreditCard;
    switch (type) {
      case 'credit_card':
        Icon = CreditCard;
        break;
      case 'file_badge':
        Icon = FileBadge;
        break;
      case 'clipboard_check':
        Icon = ClipboardCheck;
        break;
      case 'files':
        Icon = Files;
        break;
      case 'file_check':
        Icon = FileCheck2;
        break;
      case 'receipt':
        Icon = Receipt;
        break;
      case 'scan_face':
        Icon = ScanFace;
        break;
    }

    return (
      <div
        className={`w-11 h-11 rounded-[10px] ${containerBg} flex items-center justify-center shrink-0 transition-colors`}
      >
        <Icon className={iconClass} strokeWidth={1.8} />
      </div>
    );
  };

  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Section Heading */}
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            03 / 07 · YOUR DOCUMENTS
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Document checklist
          </h1>
          <p className="text-[15px] text-slate-500 font-normal">
            {applicantName} · {plateNumber}
          </p>
        </div>

        {/* Progress Tracker Section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="font-semibold text-slate-900">{completedCount} of {totalCount} done</span>
            <span className="text-slate-500 font-normal">Documents</span>
          </div>

          {/* 7 Segmented Bars */}
          <div className="flex items-center gap-1.5 w-full">
            {documents.map((doc, idx) => {
              const isFilled = idx < completedCount;
              return (
                <div
                  key={idx}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    isFilled ? 'bg-[#075E57]' : 'bg-[#E2E8F0]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Document Cards List */}
        <div className="space-y-3">
          {documents.map((doc) => {
            const isNeedsFix = doc.status === 'needs_fix';

            return (
              <div
                key={doc.id}
                onClick={() => onSelectDocument?.(doc.id)}
                className={`p-4 rounded-[12px] border transition-all cursor-pointer flex items-center justify-between gap-3 group active:scale-[0.99] ${
                  isNeedsFix
                    ? 'border-[#FCD34D] bg-[#FFFDF5]/60 hover:bg-[#FFFDF5]'
                    : 'border-slate-200/90 bg-white hover:border-slate-300'
                }`}
              >
                {/* Left: Icon + Title & Chip */}
                <div className="flex items-center gap-3.5 min-w-0">
                  {renderIcon(doc.iconType, doc.status)}

                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[15.5px] font-medium text-slate-900 leading-none truncate">
                      {doc.title}
                    </p>
                    <div>
                      <StatusChip status={doc.status} size="sm" />
                    </div>
                  </div>
                </div>

                {/* Right: Chevron */}
                <div className="shrink-0 text-slate-400 group-hover:text-slate-600 transition-colors">
                  <ChevronRight className="w-5 h-5" strokeWidth={1.8} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button onClick={onPrimaryAction} variant="primary">
          Upload driver’s licence
        </Button>
        <p className="text-center text-[13px] text-slate-500 font-normal">
          Your uploads are saved as you go
        </p>
      </div>
    </div>
  );
};
