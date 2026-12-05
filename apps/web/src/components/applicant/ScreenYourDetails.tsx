import React, { useState } from 'react';
import {
  Building2,
  Scan,
  ListChecks,
  CheckCircle2,
  Check,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface ScreenYourDetailsProps {
  onContinue: (details: {
    fullName: string;
    phoneNumber: string;
    plateNumber?: string;
    vehicleMake?: string;
    vehicleYear?: string;
    city?: string;
    agreed: boolean;
  }) => Promise<void>;
  /** The name and plate staff entered are what documents are checked against. */
  nameLocked?: boolean;
  plateLocked?: boolean;
  partnerName?: string;
  initialName?: string;
  initialPhone?: string;
  initialPlate?: string;
  initialMake?: string;
  initialYear?: string;
  initialCity?: string;
}

export const ScreenYourDetails: React.FC<ScreenYourDetailsProps> = ({
  onContinue,
  partnerName = 'Wheelers',
  initialName = '',
  initialPhone = '',
  initialPlate = '',
  initialMake = '',
  initialYear = '',
  initialCity = '',
  nameLocked = false,
  plateLocked = false,
}) => {
  const [fullName, setFullName] = useState(initialName);
  const [phoneNumber, setPhoneNumber] = useState(initialPhone);
  const [plateNumber, setPlateNumber] = useState(initialPlate);
  const [vehicleMake, setVehicleMake] = useState(initialMake);
  const [vehicleYear, setVehicleYear] = useState(initialYear);
  const [city, setCity] = useState(initialCity);
  const [agreed, setAgreed] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isFormValid = agreed && fullName.trim().length > 0 && phoneNumber.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onContinue({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        plateNumber: plateNumber.trim(),
        vehicleMake: vehicleMake.trim(),
        vehicleYear: vehicleYear.trim(),
        city: city.trim(),
        agreed,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Your details could not be saved.');
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Section Heading */}
        <div className="space-y-2">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            02 / 06 · YOUR DETAILS
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Your details
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            {nameLocked
              ? 'Check these details. If your name is wrong, contact the company that invited you.'
              : 'Use the same name that appears on your documents.'}
          </p>
        </div>

        {/* Driver Details Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Full Name */}
          <div className="space-y-1.5">
            <label htmlFor="applicant-name" className="block text-[15px] font-normal text-slate-800">
              Full name
            </label>
            <input
              type="text"
              id="applicant-name"
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              readOnly={nameLocked}
              placeholder="e.g. Full Legal Name"
              className="read-only:bg-slate-50 read-only:text-slate-500 w-full h-14 px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-[16px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] transition-all"
            />
          </div>

          {/* Phone Number */}
          <div className="space-y-1.5">
            <label htmlFor="applicant-phone" className="block text-[15px] font-normal text-slate-800">
              Phone number
            </label>
            <input
              type="tel"
              id="applicant-phone"
              maxLength={40}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+234 803 456 7890"
              className="w-full h-14 px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-[16px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] transition-all"
            />
            <p className="text-[13px] text-slate-500 font-normal pt-0.5">
              Use a Nigerian number you can be reached on.
            </p>
          </div>

          {/* Vehicle Plate Number */}
          <div className="space-y-1.5">
            <label htmlFor="applicant-plate" className="block text-[15px] font-normal text-slate-800">
              Vehicle plate number
            </label>
            <input
              type="text"
              id="applicant-plate"
              maxLength={20}
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              readOnly={plateLocked}
              placeholder="e.g. KJA-428AA"
              className="read-only:bg-slate-50 read-only:text-slate-500 w-full h-14 px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-[16px] uppercase placeholder:text-slate-400 placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] transition-all"
            />
          </div>

          {/* Vehicle Make & Year */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="applicant-make" className="block text-[15px] font-normal text-slate-800">
                Vehicle make
              </label>
              <input
                type="text"
                id="applicant-make"
                maxLength={100}
                value={vehicleMake}
                onChange={(e) => setVehicleMake(e.target.value)}
                placeholder="e.g. Toyota"
                className="w-full h-14 px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-[16px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="applicant-year" className="block text-[15px] font-normal text-slate-800">
                Year
              </label>
              <input
                type="text"
                id="applicant-year"
                maxLength={100}
                value={vehicleYear}
                onChange={(e) => setVehicleYear(e.target.value)}
                placeholder="e.g. 2018"
                className="w-full h-14 px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-[16px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] transition-all"
              />
            </div>
          </div>

          {/* City */}
          <div className="space-y-1.5">
            <label htmlFor="applicant-city" className="block text-[15px] font-normal text-slate-800">
              Operating city
            </label>
            <input
              type="text"
              id="applicant-city"
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Lagos"
              className="w-full h-14 px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-[16px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] transition-all"
            />
          </div>

          {/* Consent Checkbox */}
          <label
            className="relative flex items-start gap-3.5 pt-2 cursor-pointer select-none group"
          >
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="peer sr-only"
            />
            <div
              aria-hidden="true"
              className={`peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-[#075E57] w-6 h-6 rounded-[6px] flex items-center justify-center shrink-0 transition-colors mt-0.5 ${
                agreed
                  ? 'bg-[#075E57] text-white'
                  : 'border-2 border-slate-300 bg-white group-hover:border-slate-400'
              }`}
            >
              {agreed && <Check className="w-4 h-4 stroke-[2.5]" />}
            </div>
            <span className="text-[14px] text-slate-800 leading-snug">
              I agree to Orb verifying my documents and sharing the result with {partnerName}.
            </span>
          </label>
        </form>

        {/* Information Panel: Verifying for Wheelers */}
        <div className="p-4 rounded-[12px] bg-[#EDF6F4] flex items-start gap-3.5 text-slate-800">
          <div className="w-5 h-5 flex items-center justify-center text-[#075E57] shrink-0 mt-0.5">
            <Building2 className="w-5 h-5 text-[#075E57]" strokeWidth={1.8} />
          </div>
          <div className="space-y-1">
            <p className="text-[15px] font-semibold text-slate-900 leading-tight">
              You’re verifying for {partnerName}
            </p>
            <p className="text-[13.5px] text-slate-600 leading-snug">
              Your details help match your documents to the right driver profile.
            </p>
          </div>
        </div>

        {/* Information Panel 2: A simple, secure check */}
        <div className="p-4 rounded-[12px] border border-slate-200/90 bg-white space-y-3.5">
          <p className="text-[15px] font-semibold text-slate-900 tracking-tight">
            A simple, secure check
          </p>

          <div className="space-y-3">
            <div className="flex items-center gap-3 text-slate-700">
              <Scan className="w-4 h-4 text-slate-600 shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] text-slate-700 font-normal">
                Upload clear images of your documents.
              </span>
            </div>

            <div className="flex items-center gap-3 text-slate-700">
              <ListChecks className="w-4 h-4 text-slate-600 shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] text-slate-700 font-normal">
                We read them and check the details.
              </span>
            </div>

            <div className="flex items-center gap-3 text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-slate-600 shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] text-slate-700 font-normal">
                Review everything before you submit.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        {saveError && (
          <p role="alert" className="text-center text-[13px] text-rose-700">
            {saveError}
          </p>
        )}
        <Button
          onClick={handleSubmit}
          disabled={!isFormValid}
          isLoading={isSaving}
          variant="primary"
        >
          Continue
        </Button>
        <p className="text-center text-[13px] text-slate-500 font-normal">
          Next: your document checklist
        </p>
      </div>
    </div>
  );
};
