export type TemplateId = 'modern-hero' | 'editorial-split' | 'minimal-conference';

export type FontFamilyId =
  | 'Inter'
  | 'Plus Jakarta Sans'
  | 'Space Grotesk'
  | 'Playfair Display'
  | 'Merriweather';

export type SectionType =
  | 'about'
  | 'schedule'
  | 'speakers'
  | 'sponsors'
  | 'venue'
  | 'faqs'
  | 'contact';

export interface ScheduleItem {
  id: string;
  time: string;
  title: string;
  speaker?: string;
  description?: string;
}

export interface SpeakerItem {
  id: string;
  name: string;
  role: string;
  bio?: string;
  imageUrl?: string;
}

export interface SponsorItem {
  id: string;
  name: string;
  tier: string;
  logoUrl?: string;
  website?: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface LandingSection {
  id: string;
  type: SectionType;
  title: string;
  enabled: boolean;
  data: {
    content?: string;
    customImageUrl?: string;
    items?: ScheduleItem[];
    speakers?: SpeakerItem[];
    sponsors?: SponsorItem[];
    venueNotes?: string;
    directionsUrl?: string;
    faqs?: FaqItem[];
    contactName?: string;
    contactEmail?: string;
    contactPhone?: string;
    websiteUrl?: string;
  };
}

export interface LandingPageConfig {
  templateId: TemplateId;
  heroHeading: string;
  heroSubheading: string;
  ctaText: string;
  highlights: string[];
  customBannerUrl?: string;
  theme: {
    primaryColor: string;
    accentColor: string;
    backgroundColor: string;
    surfaceColor: string;
    textColor: string;
    fontFamily: FontFamilyId;
    borderRadius: 'sharp' | 'rounded' | 'pill';
    showCountdown: boolean;
    showGallery: boolean;
    showPromoVideo: boolean;
  };
  sections: LandingSection[];
}

export type FormFieldType =
  | 'short_text'
  | 'long_text'
  | 'email'
  | 'phone'
  | 'number'
  | 'dropdown'
  | 'radio'
  | 'checkbox'
  | 'date'
  | 'file';

export interface FormFieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
}

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  validation?: FormFieldValidation;
}

export interface Organization {
  id: string;
  name: string;
  email: string;
  phone: string;
  logoUrl: string | null;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface TicketCategory {
  id: string;
  eventId: string;
  name: string;
  description: string | null;
  quantity: number;
  sortOrder: number;
  _count?: { registrations: number };
  registered?: number;
  remainingSeats?: number;
  isSoldOut?: boolean;
}

export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'CANCELLED' | 'TAKEN_DOWN';

export interface EventItem {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  mode: 'OFFLINE' | 'ONLINE' | 'HYBRID';
  venue: string;
  organizerDetails: string;
  contactEmail: string;
  contactPhone: string;
  bannerUrl: string | null;
  logoUrl: string | null;
  galleryImages: string[];
  promoVideoUrl: string | null;
  status: EventStatus;
  takenDownReason?: string | null;
  maxCapacity: number;
  registrationStart: string;
  registrationEnd: string;
  landingPageConfig: LandingPageConfig;
  formSchema: FormField[];
  ticketCategories: TicketCategory[];
  _count?: { registrations: number };
  organization?: {
    id: string;
    name: string;
    logoUrl: string | null;
    description?: string;
  };
}

export interface RegistrationRecord {
  id: string;
  registrationCode: string;
  eventId: string;
  ticketCategoryId: string;
  participantName: string;
  participantEmail: string;
  participantPhone: string;
  formData: Record<string, unknown>;
  uploadedFiles: Array<{
    fieldId: string;
    fieldLabel: string;
    originalName: string;
    url: string;
  }>;
  qrPayload: string;
  qrDataUrl?: string;
  emailStatus: string;
  emailPreviewUrl?: string | null;
  createdAt: string;
  ticketCategory: {
    id: string;
    name: string;
    description?: string | null;
  };
  event?: {
    id: string;
    name: string;
    slug: string;
    eventDate?: string;
    startTime?: string;
    endTime?: string;
    mode?: string;
    venue?: string;
    bannerUrl?: string | null;
    organization?: {
      name: string;
      logoUrl: string | null;
    };
  };
}

export interface PublicAvailability {
  isOpen: boolean;
  closedReason: string | null;
  totalRegistered: number;
  remainingCapacity: number;
  categories: Array<{
    id: string;
    name: string;
    description: string | null;
    quantity: number;
    registered: number;
    remainingSeats: number;
    isSoldOut: boolean;
  }>;
}
