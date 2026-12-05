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
  required?: boolean;
}

interface ScreenDocumentChecklistProps {
  onSelectDocument?: (docId: string) => void;
  onPrimaryAction?: () => void;
  applicantName?: string;
  plateNumber?: string;
  documents?: DocumentItem[];
}

export const ScreenDocumentChecklist: React.FC<ScreenDocumentChecklistProps> = ({
  onSelectDocument,
  onPrimaryAction,
  applicantName = '',
  plateNumber = '',
  documents = [
    {
      id: 'drivers_licence',
      title: "Driver’s licence",
      status: 'not_started',
      iconType: 'credit_card',
      required: true,
    },
    {
      id: 'hackney_permit',
      title: 'Hackney permit',
      status: 'not_started',
      iconType: 'file_badge',
      required: true,
    },
    {
      id: 'vio_certificate',
      title: 'VIO inspection certificate',
      status: 'not_started',
      iconType: 'clipboard_check',
      required: true,
    },
    {
      id: 'vehicle_papers',
      title: 'Vehicle papers',
      status: 'not_started',
      iconType: 'files',
      required: false,
    },
    {
      id: 'receipt',
      title: 'A recent receipt',
      status: 'not_started',
      iconType: 'receipt',
      required: false,
    },
  ],
}) => {
  const requiredDocs = documents.filter((d) => d.required !== false);
  const completedRequiredCount = requiredDocs.filter(
    (d) => d.status === 'uploaded' || d.status === 'cleared',
  ).length;
  const totalUploadedCount = documents.filter(
    (d) => d.status === 'uploaded' || d.status === 'cleared',
  ).length;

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
            03 / 06 · YOUR DOCUMENTS
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Document checklist
          </h1>
          <p className="text-[15px] text-slate-500 font-normal">
            {[applicantName, plateNumber].filter(Boolean).join(' · ')}
          </p>
        </div>

        {/* Progress Tracker Section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="font-semibold text-slate-900">
              {completedRequiredCount} of {requiredDocs.length} required done
            </span>
            <span className="text-slate-500 font-normal">
              {totalUploadedCount} of {documents.length} uploaded
            </span>
          </div>

          {/* Segmented Progress Bars for Required Docs */}
          <div className="flex items-center gap-1.5 w-full">
            {requiredDocs.map((doc, idx) => {
              const isFilled = idx < completedRequiredCount;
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
            const isRequired = doc.required !== false;

            return (
              <button
                type="button"
                key={doc.id}
                onClick={() => onSelectDocument?.(doc.id)}
                className={`w-full text-left p-4 rounded-[12px] border transition-all cursor-pointer flex items-center justify-between gap-3 group active:scale-[0.99] ${
                  isNeedsFix
                    ? 'border-[#FCD34D] bg-[#FFFDF5]/60 hover:bg-[#FFFDF5]'
                    : 'border-slate-200/90 bg-white hover:border-slate-300'
                }`}
              >
                {/* Left: Icon + Title & Chip */}
                <div className="flex items-center gap-3.5 min-w-0">
                  {renderIcon(doc.iconType, doc.status)}

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15.5px] font-medium text-slate-900 leading-snug">
                        {doc.title}
                      </p>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.2 rounded ${
                          isRequired
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isRequired ? 'Required' : 'Optional'}
                      </span>
                    </div>
                    <div>
                      <StatusChip status={doc.status} size="sm" />
                    </div>
                  </div>
                </div>

                {/* Right: Chevron */}
                <div className="shrink-0 text-slate-400 group-hover:text-slate-600 transition-colors">
                  <ChevronRight className="w-5 h-5" strokeWidth={1.8} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button onClick={onPrimaryAction} variant="primary">
          {completedRequiredCount >= requiredDocs.length
            ? 'Review and submit'
            : 'Upload required documents'}
        </Button>
        <p className="text-center text-[13px] text-slate-500 font-normal">
          Your uploads are saved as you go
        </p>
      </div>
    </div>
  );
};
