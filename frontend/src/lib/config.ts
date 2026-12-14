const env = import.meta.env as Record<string, string | undefined>;
export const supportEmail = env.VITE_SUPPORT_EMAIL || "";
export const socials = {
  github: env.VITE_SOCIAL_GITHUB, instagram: env.VITE_SOCIAL_INSTAGRAM, twitter: env.VITE_SOCIAL_TWITTER,
  linkedin: env.VITE_SOCIAL_LINKEDIN, youtube: env.VITE_SOCIAL_YOUTUBE,
};
