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

export function createDefaultLandingPageConfig(event: {
  name: string;
  description: string;
  venue: string;
  organizerDetails: string;
  contactEmail: string;
  contactPhone: string;
}): LandingPageConfig {
  return {
    templateId: 'modern-hero',
    heroHeading: event.name,
    heroSubheading:
      event.description.length > 160
        ? `${event.description.slice(0, 157)}...`
        : event.description,
    ctaText: 'Reserve Your Seat',
    highlights: [
      'Free entry with instant QR pass',
      'Curated sessions & networking',
      'Live Q&A with speakers',
    ],
    theme: {
      primaryColor: '#4f46e5',
      accentColor: '#06b6d4',
      backgroundColor: '#f8fafc',
      surfaceColor: '#ffffff',
      textColor: '#0f172a',
      fontFamily: 'Plus Jakarta Sans',
      borderRadius: 'rounded',
      showCountdown: true,
      showGallery: true,
      showPromoVideo: true,
    },
    sections: [
      {
        id: 'sec-about',
        type: 'about',
        title: 'About the Event',
        enabled: true,
        data: {
          content: event.description,
        },
      },
      {
        id: 'sec-schedule',
        type: 'schedule',
        title: 'Event Schedule',
        enabled: true,
        data: {
          items: [
            {
              id: 'sch-1',
              time: '09:30 AM - 10:00 AM',
              title: 'Check-in & Welcome Coffee',
              speaker: 'Organizing Team',
              description: 'Badge pickup, networking, and morning refreshments.',
            },
            {
              id: 'sch-2',
              time: '10:00 AM - 11:30 AM',
              title: 'Opening Keynote & Main Session',
              speaker: 'Featured Speaker',
              description: 'Deep dive into key themes and live demonstrations.',
            },
          ],
        },
      },
      {
        id: 'sec-speakers',
        type: 'speakers',
        title: 'Speakers & Guests',
        enabled: true,
        data: {
          speakers: [
            {
              id: 'spk-1',
              name: 'Dr. Ananya Rao',
              role: 'Principal Architect, TechLabs',
              bio: 'Leads engineering teams building scalable distributed platforms.',
            },
          ],
        },
      },
      {
        id: 'sec-sponsors',
        type: 'sponsors',
        title: 'Sponsors & Partners',
        enabled: false,
        data: {
          sponsors: [
            {
              id: 'spn-1',
              name: 'CloudScale Systems',
              tier: 'Gold Partner',
              website: 'https://example.com',
            },
          ],
        },
      },
      {
        id: 'sec-venue',
        type: 'venue',
        title: 'Venue Details',
        enabled: true,
        data: {
          venueNotes: `Join us at ${event.venue}. Doors open 30 minutes before the start time.`,
          directionsUrl: '',
        },
      },
      {
        id: 'sec-faqs',
        type: 'faqs',
        title: 'Frequently Asked Questions',
        enabled: true,
        data: {
          faqs: [
            {
              id: 'faq-1',
              question: 'Is registration really free?',
              answer: 'Yes! All ticket categories for this event are completely free of charge.',
            },
            {
              id: 'faq-2',
              question: 'How do I receive my entry ticket?',
              answer:
                'Immediately after submitting the form, you will see your QR ticket on screen and receive a confirmation email.',
            },
          ],
        },
      },
      {
        id: 'sec-contact',
        type: 'contact',
        title: 'Contact Information',
        enabled: true,
        data: {
          contactName: event.organizerDetails,
          contactEmail: event.contactEmail,
          contactPhone: event.contactPhone,
          websiteUrl: '',
        },
      },
    ],
  };
}

export function createDefaultFormSchema(): FormField[] {
  return [
    {
      id: 'full_name',
      label: 'Full Name',
      type: 'short_text',
      required: true,
      placeholder: 'Enter your full name',
      validation: { minLength: 2, maxLength: 100 },
    },
    {
      id: 'email',
      label: 'Email Address',
      type: 'email',
      required: true,
      placeholder: 'you@example.com',
    },
    {
      id: 'phone',
      label: 'Phone Number',
      type: 'phone',
      required: true,
      placeholder: '+91 98765 43210',
    },
    {
      id: 'organization_or_college',
      label: 'College / Company',
      type: 'short_text',
      required: false,
      placeholder: 'Your university or workplace',
    },
  ];
}
