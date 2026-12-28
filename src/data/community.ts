import {CommunityConfig, PartnerContributor, StandardContributor, ROLE_CONFIGS} from "@/types/community";

export const communityCreatorMap = {
    orbb: {
        name: 'Orbb',
        role: 'creator',
        description: 'Informational and informative content with a focus on VR games!',
        link: 'https://www.youtube.com/@Orbb_',
        logo: '/images/community/orbb_logo.webp',
        featured: false,
        platform: 'youtube'
    },
    radFoxVR: {
        name: 'RadFox VR',
        role: 'creator',
        description: 'Hi :3\nI\'m a girl from Russia who loves VR! \nHere on youtube I upload good games, funny moments, tutorials aaand some other stuff.',
        link: 'https://www.youtube.com/@RadFoxVRuniversity',
        logo: '/images/community/radFoxVR_logo.webp',
        featured: false,
        platform: 'youtube'
    },
    plumberKarl: {
        name: 'PlumberKarl',
        role: 'creator',
        description: 'I am a full time self-employed plumber/gasfitter. I play a lot of shooters, adventure and puzzle like games; any VR as well.',
        link: 'https://www.twitch.tv/plumberkarl',
        logo: '/images/logo-placeholder-image.webp',
        featured: false,
        platform: 'twitch'
    },
    'aboleth': {
        name: 'Aboleth',
        role: 'creator',
        featured: true,
        description: 'Deep Dives into VR games.',
        link: 'https://abolethvr.substack.com/',
        logo: '/images/community/aboleth_logo.webp',
        platform: 'website'
    }
} as const;

export const partnerMap = {
    moonst3ad: {
        name: 'Moonst3ad',
        role: 'partner',
        description: 'FPS and shooter streams, gameplay highlights, and community.',
        link: 'https://moonst3ad.com/',
        logo: '/images/community/moonst3ad_logo.webp',
        platform: 'website',
        socialLinks: [
            {label: 'Twitch', href: 'https://www.twitch.tv/moonst3ad'},
            {label: 'YouTube', href: 'https://www.youtube.com/@Moonst3ad'},
            {label: 'Kick', href: 'https://kick.com/moonst3ad'},
            {label: 'Telegram', href: 'https://t.me/moonst3ad'},
            {label: 'TikTok', href: 'https://www.tiktok.com/@moonst3ad'},
        ],
    },
} as const;

// Partners - get priority positioning and enhanced features
const partners: PartnerContributor[] = Object.values(partnerMap) as PartnerContributor[];

// Content Creators
const creators: StandardContributor[] = Object.values(communityCreatorMap) as StandardContributor[];

// Contributors (developers, data contributors, etc.)
const contributors: StandardContributor[] = [
    // Add technical contributors here
];

// Supporters (community members, donors, etc.)
const supporters: StandardContributor[] = [
    {
        name: 'Ken Ross',
        role: 'supporter',
        featured: true,
    },
    {
        name: 'Genosse aus der UsbSSR',
        role: 'supporter',
        featured: true,
        description: 'Shares ExfilZone 3D models and chat stickers.',
        platform: 'telegram',
        socialLinks: [
            {label: 'Telegram', href: 'https://t.me/Valger3D'},
            {label: 'Sketchfab', href: 'https://sketchfab.com/Valger/collections/contractors-showdown-exfilzone-5d45f6c45a6c434dbaff9aa90fa28c5f'},
        ],
    },
    {
        name: 'zaymax',
        role: 'supporter',
        featured: true,
    }
];

// Main community configuration
export const communityConfig: CommunityConfig = {
    partners,
    creators,
    contributors,
    supporters
};

// Enhanced role config function
export const getRoleConfig = (role: string) => {
    return ROLE_CONFIGS[role] || {
        label: role,
        color: 'text-ink-400',
        borderColor: 'border-line-800',
        bgColor: 'bg-steel-800',
        priority: 999
    };
};

// Helper functions for the new structure
export const getAllContributorsByRole = () => {
    return {
        partners: communityConfig.partners.sort((a, b) => (a.priority || 999) - (b.priority || 999)),
        creators: communityConfig.creators,
        contributors: communityConfig.contributors,
        supporters: communityConfig.supporters
    };
};

export const getFeaturedPartners = () => {
    return communityConfig.partners.filter(partner => partner.featured);
};

export const getHighlightedContributors = () => {
    return communityConfig.partners.filter(partner => partner.highlighted);
};
