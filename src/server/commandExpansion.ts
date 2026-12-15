import crypto from 'node:crypto';
import type { BotCommandDefinition, CommandCategory } from './commandRegistry.ts';
import { generateAiResponse } from './aiService.ts';

type BlueprintTuple = [name: string, emoji: string, topic: string, mode?: 'ai' | 'bridge' | 'calc' | 'text' | 'gen'];

const CATEGORY_BLUEPRINTS: Array<{ category: CommandCategory; items: BlueprintTuple[] }> = [
  {
    category: 'General',
    items: [
      ['start', '🚀', 'Welcome overview for BWD-XMD V2.0', 'text'],
      ['version', '🏷️', 'BWD-XMD V2.0 build details', 'text'],
      ['status', '📡', 'Live system readiness snapshot', 'text'],
      ['ownerinfo', '👑', 'Platform owner & developer contact', 'calc'],
      ['donate', '💙', 'Ecosystem support details', 'text'],
      ['links', '🔗', 'BWD-XMD official ecosystem links', 'text'],
      ['changelog', '📝', 'Latest BWD-XMD 2.0 release notes', 'text'],
      ['credits', '✨', 'Credits & acknowledgements', 'text'],
      ['faq', '❓', 'Frequently asked questions for BWD-XMD', 'ai'],
      ['feedback', '💬', 'Format a user feedback message', 'text'],
      ['bugreport', '🐞', 'Format a structured bug report', 'text'],
      ['feature', '💡', 'Format a new feature request', 'text'],
      ['tos', '📜', 'Platform acceptable use guidelines', 'text'],
      ['privacy', '🔏', 'Data privacy summary', 'text'],
      ['invite', '📨', 'Shareable BWD-XMD /bot invite text', 'text'],
      ['speed', '⚡', 'Quick server response latency', 'calc'],
      ['servertime', '🕒', 'Current UTC & EAT server clock', 'calc'],
      ['sysinfo', '🖥️', 'Node.js runtime & platform architecture', 'calc'],
      ['whoami', '🪪', 'Current operator session summary', 'text'],
      ['botmode', '🤖', 'Current linked bot operating mode', 'text'],
      ['shortcut', '⌨️', 'Command prefix & shortcut guide', 'text'],
      ['hello', '👋', 'Friendly BWD-XMD greeting', 'text'],
      ['thanks', '🙏', 'Warm acknowledgement reply', 'text'],
      ['supportdesk', '🎧', 'Customer support guide', 'calc'],
      ['updates', '🔔', 'Recent feature rollouts', 'text'],
      ['motto', '🌟', 'Official BWD-XMD ecosystem motto', 'text'],
      ['roadmap', '🗺️', 'Upcoming platform modules preview', 'text'],
      ['contact', '📩', 'Direct BWD-XMD owner WhatsApp & Gmail', 'calc'],
    ],
  },
  {
    category: 'AI',
    items: [
      ['brain', '🧠', 'Deep reasoning with BUSH BRAIN', 'ai'],
      ['chat', '💭', 'Friendly conversational assistant', 'ai'],
      ['explain5', '🐣', 'Explain any concept simply like I am 5', 'ai'],
      ['proscons', '⚖️', 'Analyze pros and cons of any decision', 'ai'],
      ['brainstorm', '⚡', 'Generate 10 creative ideas on a topic', 'ai'],
      ['outline', '🗂️', 'Build a structured document or essay outline', 'ai'],
      ['rewrite', '✍️', 'Polish and rewrite text cleanly', 'ai'],
      ['grammar', '📖', 'Fix grammar, spelling, and clarity', 'ai'],
      ['tone-pro', '💼', 'Convert text to executive formal tone', 'ai'],
      ['tone-casual', '😊', 'Convert text to warm friendly tone', 'ai'],
      ['email-draft', '📧', 'Draft a complete professional email', 'ai'],
      ['reply-smart', '💬', 'Craft 3 smart reply options for a message', 'ai'],
      ['pitch', '🎯', 'Write a concise 60-second startup pitch', 'ai'],
      ['slogan', '✨', 'Create memorable brand taglines', 'ai'],
      ['story', '📚', 'Write a short original story', 'ai'],
      ['poem', '🎭', 'Compose a poem on any theme', 'ai'],
      ['debate', '🏛️', 'Present strong arguments for both sides', 'ai'],
      ['eli10', '🎒', 'Clear beginner explanation for age 10+', 'ai'],
      ['compare', '🔄', 'Side-by-side comparison matrix', 'ai'],
      ['checklist-ai', '☑️', 'Turn a goal into an actionable AI checklist', 'ai'],
      ['interview', '🎤', 'Mock interview questions & strong answers', 'ai'],
      ['cv-polish', '📄', 'Improve a resume/CV bullet point', 'ai'],
      ['coverletter', '✉️', 'Draft a tailored job cover letter', 'ai'],
      ['prompt-opt', '🎛️', 'Optimize a prompt for better AI results', 'ai'],
      ['swahili-ai', '🇰🇪', 'Natural Kiswahili assistant reply', 'ai'],
      ['french-ai', '🇫🇷', 'Natural French assistant reply', 'ai'],
      ['business-plan', '📈', 'Lean 1-page business model canvas', 'ai'],
      ['swot', '🧭', 'SWOT analysis (Strengths, Weaknesses, Opportunities, Threats)', 'ai'],
      ['caption', '📱', 'Social media caption variations', 'ai'],
      ['hashtags', '🏷️', 'Targeted niche hashtag recommendations', 'ai'],
      ['hook-ai', '🪝', 'Write attention-grabbing opening lines', 'ai'],
      ['tldr-1', '⚡', 'One-sentence ultra-short AI summary', 'ai'],
      ['analogy', '🌉', 'Explain a hard idea with an everyday analogy', 'ai'],
    ],
  },
  {
    category: 'Downloads',
    items: [
      ['dl-mp4', '📽️', 'Media MP4 link validation & info', 'bridge'],
      ['dl-mp3', '🎶', 'Audio MP3 extraction via bridge', 'bridge'],
      ['dl-ig', '📸', 'Instagram media adapter', 'bridge'],
      ['dl-fb', '📘', 'Facebook video adapter', 'bridge'],
      ['dl-tt', '🎵', 'TikTok media adapter', 'bridge'],
      ['dl-x', '🐦', 'X/Twitter media adapter', 'bridge'],
      ['dl-threads', '🧵', 'Threads media adapter', 'bridge'],
      ['dl-pin', '📌', 'Pinterest media adapter', 'bridge'],
      ['dl-spotify', '🎧', 'Spotify metadata lookup via bridge', 'bridge'],
      ['dl-soundcloud', '☁️', 'SoundCloud stream adapter', 'bridge'],
      ['dl-apk', '📦', 'Authorized Android APK hash template', 'text'],
      ['dl-pdf', '📑', 'Direct public PDF archive lookup', 'ai'],
      ['dl-book', '📖', 'Public-domain ebook search helper', 'ai'],
      ['dl-doc', '🗞️', 'Public-domain documentary finder', 'ai'],
      ['dl-nasa', '🚀', 'NASA public media archive query', 'ai'],
      ['dl-audio', '🔊', 'Free Creative Commons audio search tip', 'ai'],
      ['dl-font', '🔤', 'Open-source Google Font recommendation', 'ai'],
      ['dl-icon', '🧩', 'Open-source SVG icon pack guide', 'ai'],
      ['dl-dataset', '📊', 'Open public dataset finder', 'ai'],
      ['dl-wallpaper', '🖼️', 'Public-domain artwork search guide', 'ai'],
      ['dl-verify', '✅', 'Check direct download filename safety', 'calc'],
      ['dl-size', '📏', 'Convert file bytes into MB/GB cleanly', 'calc'],
      ['dl-checksum', '🔐', 'Verify SHA-256 download integrity format', 'calc'],
      ['dl-mirror', '🌐', 'List trusted open-source CDN mirrors', 'text'],
      ['dl-license', '⚖️', 'Explain Creative Commons / MIT licenses', 'ai'],
      ['dl-podcast', '🎙️', 'Public-domain podcast feed search guide', 'ai'],
      ['dl-sheet', '📑', 'Open CSV/spreadsheet public repository tips', 'ai'],
      ['dl-github', '🐙', 'Format raw GitHub public release archive URLs', 'text'],
    ],
  },
  {
    category: 'Media',
    items: [
      ['aspect', '📐', 'Calculate 16:9 / 9:16 / 4:3 dimensions', 'calc'],
      ['bitrate', '📊', 'Estimate video file size from bitrate & minutes', 'calc'],
      ['fps-ms', '🎞️', 'Convert FPS into frame duration in ms', 'calc'],
      ['res-4k', '📺', '4K UHD & HD resolution reference', 'text'],
      ['codec-info', '🧩', 'Compare H.264, H.265, VP9 & AV1 codecs', 'ai'],
      ['mime-type', '🏷️', 'Lookup MIME type for media extensions', 'calc'],
      ['caption-srt', '💬', 'Format a valid SRT subtitle timestamp block', 'gen'],
      ['vtt-header', '📃', 'Generate WebVTT subtitle file header', 'text'],
      ['thumbnail-idea', '🖼️', 'Click-worthy YouTube thumbnail concept', 'ai'],
      ['hook-media', '🪝', '3-second opening hook for short video', 'ai'],
      ['storyboard', '🎬', 'Scene-by-scene short video storyboard', 'ai'],
      ['broll-list', '🎥', 'B-roll shot list generator for a topic', 'ai'],
      ['podcast-intro', '🎙️', 'Draft a crisp podcast opening script', 'ai'],
      ['audio-eq', '🎚️', 'Recommended vocal EQ & compression settings', 'ai'],
      ['lufs-target', '🔊', 'Loudness targets for Spotify, YouTube & TikTok', 'text'],
      ['color-grade', '🎨', 'LUT & color grading mood suggestions', 'ai'],
      ['stream-tips', '📡', 'OBS bitrate & keyframe recommendations', 'text'],
      ['green-screen', '🟩', 'Chroma key lighting setup guide', 'text'],
      ['watermark-pos', '💧', 'Safe title & logo margin guidelines', 'text'],
      ['exif-guide', '📷', 'Explain EXIF camera metadata fields', 'ai'],
      ['iso-exposure', '📸', 'Exposure triangle tips for low light', 'ai'],
      ['reel-pacing', '⏱️', 'Short-form cut timing & retention blueprint', 'ai'],
      ['music-mood', '🎼', 'Suggest background music mood for a scene', 'ai'],
      ['poster-copy', '🪧', 'Event flyer & poster copywriting', 'ai'],
      ['media-brief', '📋', 'Creative production brief generator', 'ai'],
      ['aspect-916', '📱', 'Vertical Reels/TikTok 1080x1920 safe zone guide', 'text'],
      ['sub-style', '💬', 'Readable high-contrast subtitle styling guide', 'text'],
      ['mic-check', '🎙️', 'Pre-recording microphone room checklist', 'text'],
    ],
  },
  {
    category: 'Group Management',
    items: [
      ['mute', '🔇', 'Mute WhatsApp group for non-admins', 'bridge'],
      ['unmute', '🔊', 'Unmute WhatsApp group chat', 'bridge'],
      ['hidetag', '👻', 'Notify all group members cleanly', 'bridge'],
      ['addmember', '➕', 'Add member to WhatsApp group', 'bridge'],
      ['revoke', '🔄', 'Reset WhatsApp group invite link', 'bridge'],
      ['setgname', '✏️', 'Update group subject via bridge', 'bridge'],
      ['setgdesc', '📝', 'Update group description via bridge', 'bridge'],
      ['warn', '⚠️', 'Issue structured group warning template', 'text'],
      ['unwarn', '✅', 'Clear member warning template', 'text'],
      ['icebreaker', '❄️', 'Fun group conversation starter question', 'ai'],
      ['standup-msg', '🗓️', 'Daily team check-in prompt for groups', 'text'],
      ['event-invite', '🎉', 'Clean WhatsApp event RSVP template', 'gen'],
      ['agenda', '📋', 'Meeting agenda formatter for groups', 'ai'],
      ['minutes', '🗒️', 'Summarize group chat notes into minutes', 'ai'],
      ['vote-tally', '🗳️', 'Format poll results cleanly', 'text'],
      ['onboarding', '🤝', 'New member onboarding message', 'ai'],
      ['mod-reply', '🛡️', 'Polite moderator de-escalation reply', 'ai'],
      ['pin-notice', '📌', 'Pinned announcement box formatter', 'gen'],
      ['digest', '📰', 'Weekly community recap template', 'ai'],
      ['qa-session', '🎤', 'Host a structured Q&A announcement', 'ai'],
      ['role-list', '👥', 'Community moderator role responsibilities', 'text'],
      ['quiet-hours', '🌙', 'Group quiet-hours notice template', 'text'],
      ['contest-rules', '🏆', 'Fair community giveaway rules template', 'text'],
      ['feedback-poll', '📊', 'Community satisfaction check-in message', 'text'],
      ['farewell', '👋', 'Respectful member exit note', 'text'],
      ['birthday-msg', '🎂', 'Warm group birthday shoutout template', 'gen'],
      ['poll-quick', '📊', 'Quick Yes/No community vote template', 'gen'],
      ['spotlight', '🌟', 'Member of the week shoutout template', 'gen'],
    ],
  },
  {
    category: 'Administration',
    items: [
      ['setprefix', '⚙️', 'Show configured bot command prefix (.)', 'text'],
      ['restart-note', '🔄', 'Admin maintenance window notice', 'gen'],
      ['audit-summary', '📜', 'Admin audit checklist summary', 'text'],
      ['ban-notice', '🚫', 'Formal policy violation notice template', 'text'],
      ['whitelist', '✅', 'Manage linked user allowlist status', 'text'],
      ['blacklist', '⛔', 'Block unlinked/abusive sender policy', 'text'],
      ['sla-report', '⏱️', 'Service uptime & response SLA template', 'text'],
      ['incident', '🚨', 'Incident post-mortem report template', 'ai'],
      ['rollout', '🚀', 'Feature rollout internal checklist', 'ai'],
      ['backup-check', '💾', 'Database backup verification checklist', 'text'],
      ['env-audit', '🔑', 'List non-secret server env keys required', 'text'],
      ['quota-info', '📊', 'Explain Basic / Pro / Premium tier limits', 'text'],
      ['tier-matrix', '💎', 'Compare Basic, Pro, and Admin Premium tiers', 'text'],
      ['admin-sop', '📘', 'Platform moderation SOP template', 'ai'],
      ['escalation', '📣', 'Support escalation matrix template', 'text'],
      ['release-note', '🏷️', 'Generate clean release notes from bullets', 'ai'],
      ['downtime-msg', '🛠️', 'Scheduled downtime user notice', 'gen'],
      ['recovery-msg', '🟢', 'All-systems-operational notice', 'gen'],
      ['compliance', '⚖️', 'Platform safety & compliance checklist', 'text'],
      ['kpi-brief', '📈', 'Weekly platform KPI summary template', 'ai'],
      ['team-sync', '🤝', 'Admin shift handover template', 'text'],
      ['bridge-info', '🌉', 'WhatsApp Bridge deployment checklist', 'text'],
      ['rules-audit', '🛡️', 'Firestore security rules verification checklist', 'text'],
      ['rate-policy', '🚦', 'API rate-limiting policy overview', 'text'],
      ['owner-sign', '👑', 'Official Powered by Bush signature block', 'calc'],
      ['policy-sync', '🔄', 'Admin security policy review prompt', 'text'],
      ['role-check', '🪪', 'Check Basic / Pro / Admin Premium tier rules', 'text'],
      ['deploy-check', '🚀', 'Pre-deploy verification checklist', 'text'],
    ],
  },
  {
    category: 'Stickers',
    items: [
      ['to-gif', '🎞️', 'Convert sticker/video via bridge', 'bridge'],
      ['take', '🏷️', 'Set sticker pack watermark via bridge', 'bridge'],
      ['emojimix', '🤪', 'Suggest creative emoji combinations', 'ai'],
      ['sticker-quote', '💭', 'Format crisp text for quote stickers', 'gen'],
      ['meme-top', '😂', 'Generate punchy meme caption pairs', 'ai'],
      ['reaction-pack', '🎭', 'Curated WhatsApp emoji reaction sets', 'text'],
      ['pack-names', '📦', 'Creative sticker pack title ideas', 'ai'],
      ['ascii-art', '👾', 'Generate clean text banner art', 'gen'],
      ['kaomoji', '😊', 'Random expressive text kaomoji', 'calc'],
      ['heart-art', '💖', 'Decorative heart symbol combinations', 'text'],
      ['badge-text', '🔖', 'Boxed Unicode text badge generator', 'gen'],
      ['fancy-font', '✨', 'Convert text to bold Unicode style', 'calc'],
      ['mono-text', '⌨️', 'Wrap text in monospace WhatsApp formatting', 'calc'],
      ['strike-text', '✂️', 'Format strikethrough WhatsApp text', 'calc'],
      ['quote-block', '❝', 'Format WhatsApp blockquote text', 'calc'],
      ['divider', '➖', 'Stylish Unicode section dividers', 'text'],
      ['sparkle-wrap', '🌟', 'Decorate a headline with sparkles', 'calc'],
      ['bullet-emoji', '🔹', 'Convert lines into emoji bullets', 'calc'],
      ['countdown-art', '⏳', 'Visual progress bar text generator', 'calc'],
      ['stars-rate', '⭐', 'Generate 5-star visual rating bar', 'calc'],
      ['sticker-mood', '😎', 'Curated sticker mood captions', 'ai'],
      ['emoji-story', '🎭', 'Tell a 4-emoji micro story', 'ai'],
      ['frame-box', '🖼️', 'Wrap short text inside a neat Unicode frame', 'gen'],
    ],
  },
  {
    category: 'Images',
    items: [
      ['img-prompt', '🎨', 'Craft ultra-detailed AI image prompts', 'ai'],
      ['logo-brief', '🔷', 'Brand logo concept & prompt builder', 'ai'],
      ['banner-spec', '🖼️', 'Social banner pixel dimensions cheat sheet', 'text'],
      ['rgb-to-hex', '🌈', 'Convert R,G,B values into #HEX code', 'calc'],
      ['contrast-tip', '👁️', 'WCAG AA/AAA color contrast guide', 'text'],
      ['palette-cyber', '⚡', 'BWD-XMD neon cyber-city hex palette', 'text'],
      ['palette-gen', '🎨', 'Generate themed 5-color hex palettes', 'ai'],
      ['golden-ratio', '🐚', 'Calculate golden-ratio layout dimensions', 'calc'],
      ['dpi-calc', '📐', 'Print size in inches from pixels & DPI', 'calc'],
      ['svg-circle', '⭕', 'Generate clean SVG circle badge markup', 'gen'],
      ['svg-gradient', '🌅', 'Generate CSS/SVG neon gradient snippet', 'gen'],
      ['avatar-idea', '🧑‍🚀', 'Cyberpunk avatar visual prompt ideas', 'ai'],
      ['mockup-copy', '📱', 'App store screenshot headline ideas', 'ai'],
      ['alt-text', '♿', 'Write descriptive accessible alt-text', 'ai'],
      ['icon-grid', '⊞', 'UI icon sizing & stroke guidelines', 'text'],
      ['favicon-spec', '🔖', 'Web & PWA icon sizes reference', 'text'],
      ['wallpaper-size', '🖥️', 'Phone & desktop 4K wallpaper dimensions', 'text'],
      ['shadow-css', '🌑', 'Soft glassmorphism box-shadow generator', 'text'],
      ['blur-css', '🪟', 'Backdrop-filter glassmorphism CSS snippet', 'text'],
      ['gradient-css', '🌌', 'Electric cyan-purple Tailwind gradient classes', 'text'],
      ['poster-layout', '🪧', 'Visual hierarchy checklist for flyers', 'text'],
      ['moodboard', '🎭', 'Visual moodboard keywords generator', 'ai'],
      ['crop-ratio', '✂️', 'Calculate cropped width/height by ratio', 'calc'],
      ['qr-vcard', '📇', 'Format vCard text ready for .qrcode', 'gen'],
      ['qr-wifi', '📶', 'Format Wi-Fi QR string ready for .qrcode', 'gen'],
      ['thumb-size', '📐', 'YouTube & Reels thumbnail pixel specs', 'text'],
      ['dark-palette', '🌃', 'Cyberpunk dark glassmorphism color hexes', 'text'],
      ['banner-copy', '🪧', 'Crisp hero banner headline & subtitle', 'ai'],
    ],
  },
  {
    category: 'Video',
    items: [
      ['vid-script', '🎬', 'Write a 60-second video script', 'ai'],
      ['yt-titles', '📺', 'Generate 5 engaging video titles', 'ai'],
      ['yt-desc', '📝', 'SEO-friendly video description template', 'ai'],
      ['chapters', '⏱️', 'Format clickable video chapter timestamps', 'gen'],
      ['cut-calc', '✂️', 'Calculate trimmed clip duration', 'calc'],
      ['reel-ideas', '📱', 'Short-form video topic ideas', 'ai'],
      ['teleprompter', '📜', 'Clean text into easy-to-read script lines', 'ai'],
      ['vo-pacing', '🗣️', 'Estimate voiceover seconds from word count', 'calc'],
      ['shot-angles', '🎥', 'Camera angle & framing reference guide', 'text'],
      ['lighting-3pt', '💡', '3-point studio lighting setup guide', 'text'],
      ['cinejoy-tip', '🍿', 'Open Cinejoy & Cinema inside Universal TV', 'text'],
      ['stream-res', '📶', 'Recommended internet speed for HD/4K streaming', 'text'],
      ['trailer-hook', '🔥', 'Dramatic trailer voiceover lines', 'ai'],
      ['outro-cta', '👋', 'Polite subscribe/follow outro scripts', 'ai'],
      ['bts-ideas', '🎬', 'Behind-the-scenes content prompts', 'ai'],
      ['loop-script', '🔁', 'Seamless looping short-video script', 'ai'],
      ['doc-outline', '🎞️', 'Mini-documentary 3-act outline', 'ai'],
      ['vlog-plan', '🎒', 'Day-in-the-life vlog shot checklist', 'text'],
      ['tutorial-flow', '🎓', 'Clear software tutorial pacing template', 'text'],
      ['render-est', '⏳', 'Estimate video upload time by Mbps & MB', 'calc'],
      ['cine-tips', '🎥', 'Watch free cinema & live TV via Universal TV', 'text'],
      ['intro-hook', '⚡', '5-second engaging YouTube intro formula', 'ai'],
      ['vid-tags', '🏷️', 'Generate discoverable video keyword tags', 'ai'],
    ],
  },
  {
    category: 'Audio',
    items: [
      ['song-search', '🔎', 'Find music & radio tips in Audio Hub', 'text'],
      ['radio-ke', '🇰🇪', 'List live Kenyan FM stations in Audio Hub', 'text'],
      ['radio-world', '🌍', 'List global live audio streams in Audio Hub', 'text'],
      ['lyrics-write', '🎤', 'Write original verse & chorus lyrics', 'ai'],
      ['chord-prog', '🎹', 'Suggest musical chord progressions by mood', 'ai'],
      ['scale-notes', '🎼', 'Major & minor musical scale notes lookup', 'calc'],
      ['semitone', '🎚️', 'Calculate pitch shift frequency ratio', 'calc'],
      ['delay-ms', '⏱️', 'Audio reverb/delay ms from BPM', 'calc'],
      ['sample-rate', '🎧', 'Compare 44.1kHz, 48kHz & 96kHz audio', 'text'],
      ['podcast-ep', '🎙️', 'Generate podcast episode outline & questions', 'ai'],
      ['afrobeat-bpm', '🥁', 'Typical BPM ranges for Afrobeats, Amapiano & Gengetone', 'text'],
      ['synth-patch', '🎛️', 'Ambient pad synth sound design recipe', 'ai'],
      ['mic-gain', '🎤', 'Clean vocal recording gain-staging guide', 'text'],
      ['master-check', '✅', 'Pre-release audio mastering checklist', 'text'],
      ['jingle-script', '📻', '15-second radio/brand audio jingle script', 'ai'],
      ['playlist-mood', '🎵', 'Curate track mood ideas for a vibe', 'ai'],
      ['rhyme', '📝', 'Find creative rhymes for a word', 'ai'],
      ['beat-count', '🥁', 'Calculate total beats in bars & BPM', 'calc'],
      ['tts-tips', '🗣️', 'Write natural text-to-speech punctuation', 'ai'],
      ['sound-fx', '🔊', 'Foley & sound effect layering ideas', 'ai'],
      ['dj-drop', '🎧', 'Energetic DJ/radio drop script', 'ai'],
      ['chorus-hook', '🎶', 'Catchy song chorus hook ideas', 'ai'],
      ['audio-hub', '📻', 'Multi-site audio & live radio search guide', 'text'],
    ],
  },
  {
    category: 'Search',
    items: [
      ['factcheck', '🔍', 'Analyze a claim for verifiable facts vs gaps', 'ai'],
      ['synonym', '📖', 'Synonyms & nuanced word alternatives', 'ai'],
      ['antonym', '↔️', 'Opposite words with usage examples', 'ai'],
      ['etymology', '🏛️', 'Origin and history of an English word', 'ai'],
      ['idiom', '💬', 'Explain an idiom or proverb clearly', 'ai'],
      ['country', '🌍', 'Country capital, currency & key facts', 'ai'],
      ['book-brief', '📚', 'Key takeaways from a famous book', 'ai'],
      ['bio', '👤', 'Concise biography of a historical figure', 'ai'],
      ['timeline', '🗓️', 'Historical timeline for a topic or era', 'ai'],
      ['tech-stack', '🧱', 'Compare frameworks & tech stacks', 'ai'],
      ['acronym', '🔤', 'Expand and explain technical acronyms', 'ai'],
      ['law-basics', '⚖️', 'General overview of a legal/compliance term', 'ai'],
      ['science', '🔬', 'Clear scientific explanation of a phenomenon', 'ai'],
      ['space-fact', '🪐', 'Astronomy & space exploration fact', 'ai'],
      ['ocean-fact', '🌊', 'Marine biology & oceanography insight', 'ai'],
      ['africa-fact', '🌍', 'African history, innovation & geography fact', 'ai'],
      ['kenya-info', '🇰🇪', 'Kenya counties, heritage & civic facts', 'ai'],
      ['cuisine', '🍲', 'Recipe & origin of a dish', 'ai'],
      ['myth-bust', '🧪', 'Science-backed myth clarification', 'ai'],
      ['glossary', '📘', 'Generate a 5-term glossary for any field', 'ai'],
      ['capital', '🏛️', 'Capital city & region lookup', 'ai'],
      ['currency-fact', '💱', 'Explain a country currency & history', 'ai'],
      ['inventors', '💡', 'Who invented a technology & when', 'ai'],
    ],
  },
  {
    category: 'Utilities',
    items: [
      ['percent', '💯', 'Calculate percentage (X% of Y)', 'calc'],
      ['pct-change', '📊', 'Calculate percentage increase/decrease', 'calc'],
      ['discount', '🏷️', 'Calculate sale price after discount %', 'calc'],
      ['tip', '🧾', 'Split bill & calculate service tip', 'calc'],
      ['bmi', '⚖️', 'Calculate Body Mass Index (kg & cm)', 'calc'],
      ['age', '🎂', 'Calculate exact age from YYYY-MM-DD', 'calc'],
      ['days-until', '📅', 'Days remaining until a target YYYY-MM-DD', 'calc'],
      ['random-num', '🎲', 'Cryptographic random integer in range', 'calc'],
      ['pick', '🎯', 'Fairly pick 1 item from comma list', 'calc'],
      ['shuffle', '🔀', 'Randomly shuffle a comma-separated list', 'calc'],
      ['reverse', '🔄', 'Reverse characters of input text', 'calc'],
      ['sort-lines', '📶', 'Sort comma-separated items A-Z', 'calc'],
      ['dedupe', '🧹', 'Remove duplicate items from a list', 'calc'],
      ['len', '📏', 'Exact character, byte & line count', 'calc'],
      ['roman', '🏛️', 'Convert integer (1-3999) to Roman numerals', 'calc'],
      ['binary', '0️⃣', 'Convert text or number to binary', 'calc'],
      ['hex-str', '🔠', 'Convert text to hexadecimal bytes', 'calc'],
      ['morse', '📡', 'Translate text into Morse code', 'calc'],
      ['rot13', '🔐', 'Apply classic ROT13 text cipher', 'calc'],
      ['temp-all', '🌡️', 'Convert Celsius to Fahrenheit & Kelvin', 'calc'],
      ['speed-conv', '🚗', 'Convert km/h <-> mph <-> m/s', 'calc'],
      ['data-conv', '💾', 'Convert MB <-> GB <-> TB cleanly', 'calc'],
      ['fuel-cost', '⛽', 'Estimate trip fuel liters & distance', 'calc'],
      ['compound', '💰', 'Compound interest projection calculator', 'calc'],
      ['loan-emi', '🏦', 'Monthly loan installment calculator', 'calc'],
      ['split-even', '🤝', 'Divide a total evenly across N people', 'calc'],
      ['pace', '🏃', 'Calculate running pace min/km', 'calc'],
      ['aspect-fit', '📐', 'Scale width/height preserving ratio', 'calc'],
      ['passgen', '🔑', 'Generate strong random 16-char password', 'calc'],
      ['pin-gen', '🔢', 'Generate random cryptographic 6-digit PIN', 'calc'],
      ['greet-time', '🌤️', 'Time-aware Kenyan/EAT greeting', 'text'],
      ['utc-now', '🌐', 'Exact ISO-8601 UTC timestamp now', 'calc'],
      ['char-count', '🔤', 'Count uppercase, lowercase & digits', 'calc'],
    ],
  },
  {
    category: 'Productivity',
    items: [
      ['daily-plan', '📅', 'Build a time-blocked daily schedule', 'ai'],
      ['eisenhower', '🧭', 'Sort tasks into Urgent/Important matrix', 'ai'],
      ['okr', '🎯', 'Draft 3 measurable Objectives & Key Results', 'ai'],
      ['smart-goal', '✅', 'Convert a wish into a SMART goal', 'ai'],
      ['habit-loop', '🔁', '21-day habit tracker framework', 'ai'],
      ['meeting-prep', '🤝', '5 sharp questions before any meeting', 'ai'],
      ['retro', '🪞', 'Sprint retrospective (Start, Stop, Continue)', 'text'],
      ['sop', '📘', 'Standard Operating Procedure generator', 'ai'],
      ['memo', '🗒️', 'Concise 1-page executive memo draft', 'ai'],
      ['decision-log', '⚖️', 'Structured decision record template', 'gen'],
      ['note-cornell', '📓', 'Format notes into Cornell study layout', 'ai'],
      ['weekly-review', '📊', 'Friday weekly review reflection prompts', 'text'],
      ['focus-music', '🎧', 'Suggest focus soundtrack & sprint tips', 'text'],
      ['priority-top3', '🏆', 'Narrow tasks down to top 3 MITs', 'ai'],
      ['delegate', '📤', 'Write clear task delegation instructions', 'ai'],
      ['email-triage', '📥', '4D inbox zero method summary', 'text'],
      ['budget-503020', '💵', 'Calculate 50/30/20 budget split from income', 'calc'],
      ['travel-pack', '🧳', 'Smart packing checklist for trip duration', 'ai'],
      ['study-blocks', '⏰', 'Convert available hours into study blocks', 'calc'],
      ['affirmation', '🌟', 'Positive focused productivity mindset prompt', 'ai'],
      ['deep-work', '🧠', '90-minute distraction-free block checklist', 'text'],
      ['standup-3', '📝', 'Format Yesterday / Today / Blockers update', 'gen'],
      ['goal-90d', '🎯', '90-day milestone breakdown template', 'ai'],
    ],
  },
  {
    category: 'Games',
    items: [
      ['d20', '🎲', 'Roll a fair 20-sided RPG die', 'calc'],
      ['d12', '🎲', 'Roll a fair 12-sided die', 'calc'],
      ['d100', '💯', 'Roll a 1-100 percentile die', 'calc'],
      ['8ball', '🎱', 'Classic Magic 8-Ball friendly reply', 'calc'],
      ['truth', '💬', 'Fun clean Truth question prompt', 'calc'],
      ['dare', '🔥', 'Friendly clean Dare challenge', 'calc'],
      ['wouldyourather', '🤔', 'Interesting Would You Rather dilemma', 'ai'],
      ['word-scramble', '🔤', 'Scramble a word for group guessing', 'calc'],
      ['anagram', '🧩', 'Check if two words are anagrams', 'calc'],
      ['palindrome', '🔁', 'Check if a phrase is a palindrome', 'calc'],
      ['guess-hint', '🕵️', '20-questions mystery object hint', 'ai'],
      ['emoji-quiz', '🎬', 'Guess the movie/tech from emojis', 'ai'],
      ['math-sprint', '🧮', 'Quick mental arithmetic challenge', 'calc'],
      ['typing-prompt', '⌨️', 'Generate a fun speed-typing sentence', 'calc'],
      ['hangman-word', '🔤', 'Pick a masked mystery word with hint', 'calc'],
      ['name-gen', '⚔️', 'Generate cyberpunk or fantasy character names', 'ai'],
      ['quest-hook', '🗺️', 'Generate an RPG tabletop adventure hook', 'ai'],
      ['team-split', '👥', 'Split comma-separated players into 2 fair teams', 'calc'],
      ['bingo-card', '🎯', 'Generate 5x5 random Bingo numbers', 'calc'],
      ['lotto-pick', '🍀', 'Pick 6 unique random numbers (1-49)', 'calc'],
      ['card-draw', '🃏', 'Draw random playing card(s) from 52-card deck', 'calc'],
      ['chess-tip', '♟️', 'Practical chess opening or endgame tip', 'ai'],
      ['story-chain', '📖', 'Write 2 cliffhanger sentences for group story', 'ai'],
      ['compliment', '💛', 'Send a wholesome friendly compliment', 'calc'],
      ['roast-light', '😜', 'Playful lighthearted nerd joke', 'ai'],
      ['coin-3', '🪙', 'Best-of-3 fair coin toss', 'calc'],
      ['spin-wheel', '🎡', 'Spin a fair decision wheel on comma items', 'calc'],
      ['rps-lizard', '🦎', 'Play Rock-Paper-Scissors-Lizard-Spock', 'calc'],
    ],
  },
  {
    category: 'Information',
    items: [
      ['bwd-ecosystem', '🌐', 'Overview of BWD-XMD modules & features', 'text'],
      ['tiers', '💎', 'Basic, Pro & Premium (Admin/Owner) access guide', 'text'],
      ['tv-guide', '📺', 'How to stream Live TV & Cinejoy in-app', 'text'],
      ['audio-guide', '🎵', 'How to search multi-site Audio & Radio in-app', 'text'],
      ['social-guide', '📣', 'How to set @username boost targets safely', 'text'],
      ['pair-guide', '📱', 'How to link WhatsApp for bot commands', 'text'],
      ['ai-agents-list', '🤖', 'List all 12 BUSH BRAIN specialized agents', 'text'],
      ['kenya-codes', '🇰🇪', 'Major Kenyan dialing & postal prefixes', 'text'],
      ['world-clocks', '🌍', 'Current times in Nairobi, London, NY, Tokyo', 'calc'],
      ['leap-year', '📆', 'Check if a year is a leap year', 'calc'],
      ['day-of-year', '🗓️', 'Current day number of the year & week', 'calc'],
      ['moon-guide', '🌙', 'Explain lunar phases clearly', 'text'],
      ['emergency-ke', '🚑', 'Kenya public emergency helpline numbers', 'text'],
      ['metric-si', '📏', 'SI metric prefixes (kilo to nano) table', 'text'],
      ['periodic', '⚛️', 'Lookup basic chemical element facts', 'ai'],
      ['currency-codes', '💱', 'Major ISO 4217 currency codes reference', 'text'],
      ['iso-country', '🏳️', 'Lookup country ISO-2 / dialing code', 'ai'],
      ['browser-ua', '🌐', 'Explain HTTP User-Agent headers', 'text'],
      ['dns-info', '🧭', 'Explain A, AAAA, CNAME, MX & TXT DNS records', 'text'],
      ['ports', '🔌', 'Common TCP/UDP ports reference (22, 80, 443, 3000)', 'text'],
      ['bwd-help', '🤖', 'Quick friendly BWD-XMD orientation summary', 'text'],
      ['eat-offset', '🕒', 'East Africa Time (UTC+3) info', 'text'],
      ['http-methods', '📡', 'Quick REST method safety & idempotency guide', 'text'],
    ],
  },
  {
    category: 'Developer Tools',
    items: [
      ['lorem', '📝', 'Generate clean placeholder paragraphs', 'calc'],
      ['mac-gen', '🔌', 'Generate random locally-administered MAC address', 'calc'],
      ['ipv4-check', '🌐', 'Validate IPv4 syntax and class/private range', 'calc'],
      ['cidr-info', '📡', 'Calculate IPv4 subnet mask & usable host count', 'calc'],
      ['semver', '🏷️', 'Validate and bump Semantic Version (x.y.z)', 'calc'],
      ['slug-list', '🔗', 'Batch slugify comma-separated titles', 'calc'],
      ['csv-json', '📊', 'Convert simple CSV lines into JSON array', 'calc'],
      ['json-min', '🗜️', 'Minify valid JSON onto a single line', 'calc'],
      ['env-template', '⚙️', 'Generate clean .env.example template', 'gen'],
      ['readme-md', '📘', 'Generate clean project README.md skeleton', 'ai'],
      ['gitignore-ts', '🙈', 'Standard Node/TypeScript .gitignore snippet', 'text'],
      ['dockerfile', '🐳', 'Production multi-stage Node Dockerfile template', 'text'],
      ['ts-interface', '🔷', 'Generate TypeScript interface from JSON sample', 'ai'],
      ['zod-schema', '🛡️', 'Generate Zod validation schema from description', 'ai'],
      ['sql-select', '🗄️', 'Craft parameterized PostgreSQL query example', 'ai'],
      ['express-route', '⚡', 'Express + Zod validated route snippet', 'ai'],
      ['react-hook', '⚛️', 'Generate clean custom React TypeScript hook', 'ai'],
      ['tailwind-card', '🎨', 'Dark glassmorphism Tailwind card snippet', 'text'],
      ['curl-gen', '📡', 'Build a clean curl POST JSON command', 'gen'],
      ['git-cheats', '🌿', 'Essential Git branch/rebase/stash commands', 'text'],
      ['chmod', '🔐', 'Explain numeric chmod permissions (e.g. 755, 644)', 'calc'],
      ['ascii-code', '🔠', 'Convert character(s) to ASCII/UTF-16 codes', 'calc'],
      ['escape-html', '🛡️', 'HTML-escape special characters safely', 'calc'],
      ['jwt-claims', '🪪', 'Explain standard JWT claims (iss, sub, exp, iat)', 'text'],
      ['big-o', '📈', 'Time & space complexity cheat sheet', 'text'],
      ['rest-verbs', '🌐', 'HTTP GET/POST/PUT/PATCH/DELETE semantics', 'text'],
      ['tailwind-grid', '⊞', 'Responsive Tailwind grid breakpoint snippet', 'text'],
      ['regex-cheats', '🧩', 'Common validated regex patterns (email, URL, E.164)', 'text'],
      ['openapi-tip', '📘', 'REST API documentation best practices', 'ai'],
      ['perf-audit', '🚀', 'Web Core Vitals optimization checklist', 'text'],
      ['ts-enum', '📘', 'Generate clean TypeScript union/enum snippet', 'ai'],
      ['npm-check', '📦', 'Package hygiene & dependency safety tips', 'text'],
      ['vite-tip', '⚡', 'Vite + React production build checklist', 'text'],
    ],
  },
  {
    category: 'Security',
    items: [
      ['owasp-top10', '🛡️', 'Summary of OWASP Top 10 web risks', 'text'],
      ['headers-sec', '🔒', 'Recommended HTTP security headers (CSP, HSTS)', 'text'],
      ['cors-check', '🌐', 'Explain safe CORS allowlist configuration', 'text'],
      ['ssrf-guide', '🧱', 'SSRF prevention checklist for backend fetches', 'text'],
      ['xss-prevent', '🧼', 'XSS prevention in React & Express', 'text'],
      ['sqli-prevent', '🗄️', 'Parameterized queries vs string interpolation', 'text'],
      ['hmac-verify', '✍️', 'Webhook HMAC-SHA256 verification pattern', 'text'],
      ['phish-check', '🎣', 'Spot phishing red flags in a suspicious message', 'ai'],
      ['2fa-guide', '🔐', 'Authenticator app vs SMS 2FA best practices', 'text'],
      ['key-rotate', '🔄', 'API key leak response & rotation checklist', 'text'],
      ['entropy-bits', '🎲', 'Calculate password bit-entropy from length & charset', 'calc'],
      ['csp-gen', '📜', 'Starter strict Content-Security-Policy header', 'text'],
      ['tls-info', '🔏', 'TLS 1.3 cipher & certificate basics', 'text'],
      ['rbac-design', '👥', 'Least-privilege RBAC design checklist', 'text'],
      ['sec-audit', '🔍', 'Pre-launch application security checklist', 'text'],
      ['hash-hmac', '🔐', 'Generate HMAC-SHA256 digest (key | message)', 'calc'],
      ['token-rand', '🎟️', 'Generate 32-byte cryptographically secure hex token', 'calc'],
      ['url-decode-safe', '🔗', 'Safely inspect encoded URL query parameters', 'calc'],
      ['cookie-flags', '🍪', 'HttpOnly, Secure, SameSite cookie guide', 'text'],
      ['threat-model', '🧭', 'STRIDE threat modeling quick prompt', 'ai'],
      ['link-audit', '🔗', 'Check a URL structure for suspicious phishing cues', 'ai'],
      ['secret-scan', '🕵️', 'List common accidental secret leak patterns', 'text'],
      ['zero-trust', '🛡️', 'Zero-trust verification core principles', 'text'],
    ],
  },
  {
    category: 'Automation',
    items: [
      ['webhook-retry', '🔁', 'Exponential backoff retry schedule calculator', 'calc'],
      ['cron-presets', '⏰', 'Common cron schedules (hourly, daily, weekly)', 'text'],
      ['n8n-flow', '🔗', 'Design a webhook automation workflow', 'ai'],
      ['zap-idea', '⚡', 'Automate repetitive tasks between apps', 'ai'],
      ['gh-action', '🚀', 'Generate Node.js CI GitHub Actions workflow YAML', 'text'],
      ['systemd-tip', '⚙️', 'Linux service restart & healthcheck basics', 'text'],
      ['queue-design', '📬', 'Async job queue & dead-letter pattern', 'ai'],
      ['rate-limit', '🚦', 'Calculate req/sec from requests per minute', 'calc'],
      ['alert-rule', '🚨', 'Format an automated uptime alert payload', 'gen'],
      ['bot-trigger', '🤖', 'Design keyword trigger rules for WhatsApp bot', 'ai'],
      ['auto-reply', '💬', 'Draft friendly after-hours WhatsApp auto-reply', 'ai'],
      ['lead-capture', '📋', 'WhatsApp customer intake question sequence', 'ai'],
      ['order-status', '📦', 'Order confirmation & tracking message template', 'gen'],
      ['booking-msg', '🗓️', 'Appointment confirmation message template', 'gen'],
      ['reminder-msg', '🔔', 'Polite payment/meeting reminder message', 'gen'],
      ['csv-import', '📥', 'Data cleanup automation checklist', 'text'],
      ['batch-size', '📦', 'Split N items into optimal batch chunks', 'calc'],
      ['sla-timer', '⏱️', 'Calculate deadline ISO timestamp from hours', 'calc'],
      ['heartbeat', '💓', 'Generate JSON healthcheck response example', 'gen'],
      ['workflow-audit', '✅', 'Automation error-handling checklist', 'text'],
      ['bot-link-flow', '🔗', 'How linked-user protection guards BWD-XMD bots', 'text'],
      ['retry-policy', '🔄', 'Idempotent webhook retry best practices', 'text'],
      ['cron-daily', '📆', 'Daily UTC midnight & 09:00 EAT cron expressions', 'text'],
    ],
  },
  {
    category: 'Education',
    items: [
      ['math-steps', '🧮', 'Solve & explain a math problem step-by-step', 'ai'],
      ['algebra', '✖️', 'Step-by-step algebra tutor', 'ai'],
      ['calculus', '∫', 'Derivatives & integrals intuitive tutor', 'ai'],
      ['physics', '⚛️', 'Physics concepts & formulas explained', 'ai'],
      ['chemistry', '🧪', 'Chemistry equations & concepts tutor', 'ai'],
      ['biology', '🧬', 'Biology systems & processes explained', 'ai'],
      ['python-learn', '🐍', 'Beginner Python lesson & exercise', 'ai'],
      ['ts-learn', '🔷', 'TypeScript lesson with practical code', 'ai'],
      ['flashcards', '🃏', 'Create 5 study flashcards on any topic', 'ai'],
      ['quiz-5', '📝', 'Generate a 5-question practice quiz', 'ai'],
      ['essay-hook', '✍️', 'Strong academic essay thesis & intro', 'ai'],
      ['cite-apa', '📚', 'Format an APA/MLA citation cleanly', 'ai'],
      ['vocab', '📖', 'Build vocabulary with 5 advanced words', 'ai'],
      ['french-phrase', '🇫🇷', 'Useful French phrase + pronunciation', 'ai'],
      ['spanish-phrase', '🇪🇸', 'Useful Spanish phrase + pronunciation', 'ai'],
      ['arabic-phrase', '🇸🇦', 'Useful Arabic greeting + pronunciation', 'ai'],
      ['mnemonic', '🧠', 'Create a memorable study mnemonic', 'ai'],
      ['pomodoro-tip', '🍅', 'Science-backed active recall study tips', 'text'],
      ['gpa-calc', '🎓', 'Compute average grade from comma scores', 'calc'],
      ['exam-prep', '📋', '7-day exam revision sprint plan', 'ai'],
      ['geo-quiz', '🌍', 'World geography quick quiz question', 'ai'],
      ['history-fact', '🏛️', 'Interesting verified world history insight', 'ai'],
      ['code-explain', '💻', 'Explain a code snippet line-by-line clearly', 'ai'],
    ],
  },
  {
    category: 'Entertainment',
    items: [
      ['cinejoy', '🍿', 'Launch info for Cinejoy inside Live TV Hub', 'text'],
      ['movie-pick', '🎬', 'Recommend movies by genre & mood', 'ai'],
      ['series-pick', '📺', 'Recommend binge-worthy TV series by mood', 'ai'],
      ['anime-pick', '⛩️', 'Recommend top anime by genre', 'ai'],
      ['doc-pick', '🌍', 'Recommend mind-expanding documentaries', 'ai'],
      ['quote-inspire', '✨', 'Uplifting verified wisdom quote', 'ai'],
      ['joke-clean', '😄', 'Clean friendly tech or everyday joke', 'ai'],
      ['pun', '🤣', 'Clever wordplay pun', 'ai'],
      ['funfact', '🤯', 'Surprising verified science or history fact', 'ai'],
      ['kenya-trivia', '🇰🇪', 'Kenya culture, sports & wildlife trivia', 'ai'],
      ['football-facts', '⚽', 'Classic football history & trivia', 'ai'],
      ['music-trivia', '🎵', 'Music history trivia challenge', 'ai'],
      ['riddle-brain', '🧩', 'Clever brainteaser riddle with hidden answer', 'ai'],
      ['bucket-list', '🗺️', 'Travel & adventure bucket list ideas', 'ai'],
      ['weekend-plan', '🎉', 'Fun weekend activity ideas in Nairobi/home', 'ai'],
      ['book-club', '📖', 'Book recommendation by favorite genre', 'ai'],
      ['podcast-pick', '🎙️', 'Recommended tech & storytelling podcasts', 'ai'],
      ['radio-guide', '📻', 'Guide to live radio & music search in-app', 'text'],
      ['cine-quote', '🎞️', 'Iconic classic cinema quote & film info', 'ai'],
      ['mood-boost', '🌈', 'Positive motivational pick-me-up', 'ai'],
      ['cinema-nights', '🍿', 'Curated free public-domain movie night ideas', 'ai'],
      ['music-discover', '🎵', 'Discover genres to search in Audio Hub', 'ai'],
      ['story-twist', '🎭', 'Write a clever unexpected plot twist', 'ai'],
    ],
  },
];

function computeDeterministic(name: string, args: string): string | null {
  const a = args.trim();
  switch (name) {
    case 'ownerinfo':
    case 'contact':
    case 'supportdesk':
    case 'owner-sign':
      return '👑 Developer: GEORGE BUSH · WhatsApp: 0768832979 (+254768832979) · Gmail: bushgeorge477@gmail.com · BWD-XMD V2.0 Official';
    case 'speed':
      return `⚡ Response latency: <5ms local · Server uptime: ${Math.round(process.uptime())}s`;
    case 'servertime':
      return `🕒 UTC: ${new Date().toISOString()} · Nairobi (EAT): ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'medium' }).format(new Date())}`;
    case 'sysinfo':
      return `🖥️ Node ${process.version} · Platform ${process.platform}/${process.arch} · Memory ${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB`;
    case 'dl-verify': {
      if (!a) return 'Usage: .dl-verify <filename_or_url>';
      const clean = a.split('/').pop() || a;
      const safe = /^[a-zA-Z0-9._-]+$/.test(clean);
      return `✅ Filename "${clean}" -> ${safe ? 'Safe standard characters' : 'Contains special characters (auto-sanitized on download)'}`;
    }
    case 'dl-size': {
      const bytes = Number(a);
      if (!Number.isFinite(bytes) || bytes < 0) return 'Usage: .dl-size <bytes>';
      return `📏 ${bytes} B = ${(bytes / 1024).toFixed(2)} KB · ${(bytes / 1048576).toFixed(2)} MB · ${(bytes / 1073741824).toFixed(3)} GB`;
    }
    case 'dl-checksum':
      return a.length === 64 && /^[0-9a-fA-F]+$/.test(a)
        ? `🔐 Valid 64-char SHA-256 hex digest format.`
        : '🔐 Provide a 64-character hex string to validate SHA-256 format.';
    case 'aspect': {
      const [w, h] = a.split(/[x:\s,]+/).map(Number);
      if (!w || !h) return 'Usage: .aspect <width>x<height> (e.g. 1920x1080)';
      const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
      const g = gcd(Math.round(w), Math.round(h));
      return `📐 ${w}x${h} -> Aspect Ratio ${Math.round(w) / g}:${Math.round(h) / g} (${(w / h).toFixed(2)})`;
    }
    case 'bitrate': {
      const [mbps, mins] = a.split(/[\s,|]+/).map(Number);
      if (!mbps || !mins) return 'Usage: .bitrate <mbps> <minutes> (e.g. 5 10)';
      const mb = (mbps * mins * 60) / 8;
      return `📊 ${mbps} Mbps for ${mins}m ≈ ${mb.toFixed(1)} MB (${(mb / 1024).toFixed(2)} GB)`;
    }
    case 'fps-ms': {
      const fps = Number(a) || 60;
      return `🎞️ ${fps} FPS = ${(1000 / fps).toFixed(2)} ms per frame`;
    }
    case 'mime-type': {
      const ext = a.replace(/^\./, '').toLowerCase();
      const map: Record<string, string> = {
        mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', ogg: 'audio/ogg',
        wav: 'audio/wav', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml',
        pdf: 'application/pdf', json: 'application/json', m3u8: 'application/vnd.apple.mpegurl',
      };
      return `🏷️ .${ext || 'mp4'} -> ${map[ext || 'mp4'] || 'application/octet-stream'}`;
    }
    case 'kaomoji': {
      const list = ['(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧', 'ʕ•ᴥ•ʔ', '(⌐■_■)', 'ヾ(＾∇＾)', '(づ｡◕‿‿◕｡)づ', '✨(•‿•)✨'];
      return list[crypto.randomInt(0, list.length)];
    }
    case 'fancy-font':
      return a ? `✨ *${a.toUpperCase()}*` : 'Usage: .fancy-font <text>';
    case 'mono-text':
      return a ? `\`\`\`${a}\`\`\`` : 'Usage: .mono-text <text>';
    case 'strike-text':
      return a ? `~${a}~` : 'Usage: .strike-text <text>';
    case 'quote-block':
      return a ? `> ${a}` : 'Usage: .quote-block <text>';
    case 'sparkle-wrap':
      return `✨🌟 ${a || 'BWD-XMD V2.0'} 🌟✨`;
    case 'bullet-emoji': {
      const lines = (a || 'Fast, Secure, Reliable').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
      return lines.map((l) => `🔹 ${l}`).join('\n');
    }
    case 'countdown-art': {
      const pct = Math.min(100, Math.max(0, Number(a) || 75));
      const filled = Math.round(pct / 10);
      return `⏳ [${'█'.repeat(filled)}${'░'.repeat(10 - filled)}] ${pct}%`;
    }
    case 'stars-rate': {
      const n = Math.min(5, Math.max(1, Math.round(Number(a) || 5)));
      return `${'⭐'.repeat(n)}${'☆'.repeat(5 - n)} (${n}/5)`;
    }
    case 'rgb-to-hex': {
      const nums = a.split(/[\s,]+/).map(Number);
      if (nums.length !== 3 || nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return 'Usage: .rgb-to-hex <r> <g> <b> (0-255)';
      }
      return `🌈 rgb(${nums.join(', ')}) = #${nums.map((n) => n.toString(16).padStart(2, '0').toUpperCase()).join('')}`;
    }
    case 'golden-ratio': {
      const w = Number(a) || 1200;
      return `🐚 Width ${w} -> Golden Companion ${Math.round(w / 1.618)} (Ratio 1.618)`;
    }
    case 'dpi-calc': {
      const [px, dpi] = a.split(/[\s,]+/).map(Number);
      if (!px) return 'Usage: .dpi-calc <pixels> [dpi]';
      const d = dpi || 300;
      return `📐 ${px}px @ ${d} DPI = ${(px / d).toFixed(2)} inches (${((px / d) * 2.54).toFixed(2)} cm)`;
    }
    case 'crop-ratio': {
      const [w, rw, rh] = a.split(/[\s,:x]+/).map(Number);
      if (!w || !rw || !rh) return 'Usage: .crop-ratio <width> <ratioW>:<ratioH> (e.g. 1920 16:9)';
      return `✂️ Target ${w}x${Math.round((w * rh) / rw)} (${rw}:${rh})`;
    }
    case 'cut-calc': {
      const [start, end] = a.split(/[\s-]+/).map(Number);
      if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Usage: .cut-calc <startSec> <endSec>';
      return `✂️ Clip length: ${Math.max(0, end - start)} seconds`;
    }
    case 'vo-pacing': {
      const words = Number(a) || a.split(/\s+/).filter(Boolean).length;
      return `🗣️ ${words} words ≈ ${Math.round((words / 145) * 60)}s at 145 WPM natural pace`;
    }
    case 'render-est': {
      const [mb, mbps] = a.split(/[\s,]+/).map(Number);
      if (!mb || !mbps) return 'Usage: .render-est <sizeMB> <uploadMbps>';
      return `⏳ ${mb} MB at ${mbps} Mbps ≈ ${((mb * 8) / mbps).toFixed(1)} seconds`;
    }
    case 'scale-notes': {
      const key = (a || 'C').toUpperCase();
      return `🎼 ${key} Major scale pattern: Root - W - W - H - W - W - W - H`;
    }
    case 'semitone': {
      const st = Number(a) || 2;
      return `🎚️ ${st >= 0 ? '+' : ''}${st} semitones = ${Math.pow(2, st / 12).toFixed(4)}x pitch ratio`;
    }
    case 'delay-ms': {
      const bpm = Number(a) || 120;
      return `⏱️ ${bpm} BPM · Quarter: ${(60000 / bpm).toFixed(1)}ms · Dotted 1/8: ${(45000 / bpm).toFixed(1)}ms · 1/16: ${(15000 / bpm).toFixed(1)}ms`;
    }
    case 'beat-count': {
      const [bars, sig] = a.split(/[\s,]+/).map(Number);
      const b = bars || 16;
      const s = sig || 4;
      return `🥁 ${b} bars in ${s}/4 time = ${b * s} total beats`;
    }
    case 'percent': {
      const [p, total] = a.split(/[\s,of]+/i).filter(Boolean).map(Number);
      if (!Number.isFinite(p) || !Number.isFinite(total)) return 'Usage: .percent <pct> <total>';
      return `💯 ${p}% of ${total} = ${((p / 100) * total).toFixed(2)}`;
    }
    case 'pct-change': {
      const [oldV, newV] = a.split(/[\s,]+/).map(Number);
      if (!oldV || !Number.isFinite(newV)) return 'Usage: .pct-change <old> <new>';
      const diff = ((newV - oldV) / oldV) * 100;
      return `📊 ${oldV} -> ${newV}: ${diff >= 0 ? '+' : ''}${diff.toFixed(2)}%`;
    }
    case 'discount': {
      const [price, pct] = a.split(/[\s,]+/).map(Number);
      if (!Number.isFinite(price) || !Number.isFinite(pct)) return 'Usage: .discount <price> <percentOff>';
      return `🏷️ Original ${price} - ${pct}% = ${(price * (1 - pct / 100)).toFixed(2)} (Save ${(price * (pct / 100)).toFixed(2)})`;
    }
    case 'tip': {
      const [bill, pct, ppl] = a.split(/[\s,]+/).map(Number);
      if (!bill) return 'Usage: .tip <bill> [tipPct] [people]';
      const t = pct || 10;
      const n = ppl || 1;
      const tot = bill * (1 + t / 100);
      return `🧾 Total with ${t}% tip: ${tot.toFixed(2)} (${(tot / n).toFixed(2)} per person)`;
    }
    case 'bmi': {
      const [kg, cm] = a.split(/[\s,]+/).map(Number);
      if (!kg || !cm) return 'Usage: .bmi <weightKg> <heightCm>';
      const bmi = kg / Math.pow(cm / 100, 2);
      return `⚖️ BMI: ${bmi.toFixed(1)} (${bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese'})`;
    }
    case 'age': {
      const dob = new Date(a);
      if (Number.isNaN(dob.getTime())) return 'Usage: .age YYYY-MM-DD';
      const now = new Date();
      let yrs = now.getUTCFullYear() - dob.getUTCFullYear();
      if (now.getUTCMonth() < dob.getUTCMonth() || (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate())) yrs -= 1;
      return `🎂 Age: ${yrs} years`;
    }
    case 'days-until': {
      const target = new Date(a);
      if (Number.isNaN(target.getTime())) return 'Usage: .days-until YYYY-MM-DD';
      const days = Math.ceil((target.getTime() - Date.now()) / 86400000);
      return `📅 ${days >= 0 ? `${days} days remaining` : `${Math.abs(days)} days ago`} (${target.toISOString().slice(0, 10)})`;
    }
    case 'random-num': {
      const [minRaw, maxRaw] = a.split(/[\s,-]+/).map(Number);
      const min = Number.isFinite(minRaw) ? Math.floor(minRaw) : 1;
      const max = Number.isFinite(maxRaw) && maxRaw > min ? Math.floor(maxRaw) : min + 99;
      return `🎲 Random (${min}-${max}): ${crypto.randomInt(min, max + 1)}`;
    }
    case 'pick': {
      const items = a.split(',').map((s) => s.trim()).filter(Boolean);
      if (!items.length) return 'Usage: .pick item1, item2, item3';
      return `🎯 Selected: ${items[crypto.randomInt(0, items.length)]}`;
    }
    case 'shuffle': {
      const items = a.split(',').map((s) => s.trim()).filter(Boolean);
      for (let i = items.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [items[i], items[j]] = [items[j], items[i]];
      }
      return `🔀 ${items.join(', ')}`;
    }
    case 'reverse':
      return Array.from(a || 'BWD-XMD').reverse().join('');
    case 'sort-lines':
      return a.split(',').map((s) => s.trim()).filter(Boolean).sort((x, y) => x.localeCompare(y)).join(', ');
    case 'dedupe':
      return Array.from(new Set(a.split(',').map((s) => s.trim()).filter(Boolean))).join(', ');
    case 'len':
      return `📏 Characters: ${a.length} · Bytes (UTF-8): ${Buffer.byteLength(a, 'utf8')} · Words: ${a ? a.split(/\s+/).length : 0}`;
    case 'roman': {
      let n = Math.min(3999, Math.max(1, Math.floor(Number(a) || 2026)));
      const table: Array<[number, string]> = [
        [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'],
        [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
      ];
      let out = '';
      for (const [val, sym] of table) {
        while (n >= val) { out += sym; n -= val; }
      }
      return `🏛️ ${out}`;
    }
    case 'binary':
      return Array.from(Buffer.from(a || 'BWD')).map((b) => b.toString(2).padStart(8, '0')).join(' ');
    case 'hex-str':
      return Buffer.from(a || 'BWD', 'utf8').toString('hex').toUpperCase();
    case 'morse': {
      const m: Record<string, string> = {
        A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
        K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
        U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---',
        '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', ' ': '/',
      };
      return (a || 'BWD').toUpperCase().split('').map((c) => m[c] || c).join(' ');
    }
    case 'rot13':
      return (a || 'BWD-XMD').replace(/[a-zA-Z]/g, (c) =>
        String.fromCharCode((c <= 'Z' ? 90 : 122) >= c.charCodeAt(0) + 13 ? c.charCodeAt(0) + 13 : c.charCodeAt(0) - 13),
      );
    case 'temp-all': {
      const c = Number(a);
      if (!Number.isFinite(c)) return 'Usage: .temp-all <celsius>';
      return `🌡️ ${c}°C = ${((c * 9) / 5 + 32).toFixed(2)}°F = ${(c + 273.15).toFixed(2)}K`;
    }
    case 'speed-conv': {
      const kmh = Number(a) || 100;
      return `🚗 ${kmh} km/h = ${(kmh * 0.621371).toFixed(2)} mph = ${(kmh / 3.6).toFixed(2)} m/s`;
    }
    case 'data-conv': {
      const mb = Number(a) || 1024;
      return `💾 ${mb} MB = ${(mb / 1024).toFixed(3)} GB = ${(mb / 1048576).toFixed(5)} TB`;
    }
    case 'fuel-cost': {
      const [km, kmPerL] = a.split(/[\s,]+/).map(Number);
      if (!km) return 'Usage: .fuel-cost <distanceKm> [kmPerLiter]';
      const eff = kmPerL || 14;
      return `⛽ ${km} km @ ${eff} km/L requires ${(km / eff).toFixed(2)} liters`;
    }
    case 'compound': {
      const [p, rate, yrs] = a.split(/[\s,]+/).map(Number);
      if (!p || !rate || !yrs) return 'Usage: .compound <principal> <annualRatePct> <years>';
      const total = p * Math.pow(1 + rate / 100, yrs);
      return `💰 Principal ${p} @ ${rate}% for ${yrs}y -> ${total.toFixed(2)} (Interest ${(total - p).toFixed(2)})`;
    }
    case 'loan-emi': {
      const [p, annualPct, months] = a.split(/[\s,]+/).map(Number);
      if (!p || !annualPct || !months) return 'Usage: .loan-emi <amount> <annualPct> <months>';
      const r = annualPct / 1200;
      const emi = (p * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
      return `🏦 Monthly installment: ${emi.toFixed(2)} over ${months} months (Total ${(emi * months).toFixed(2)})`;
    }
    case 'split-even': {
      const [total, n] = a.split(/[\s,]+/).map(Number);
      if (!total || !n) return 'Usage: .split-even <total> <people>';
      return `🤝 ${(total / n).toFixed(2)} per person (${n} ways)`;
    }
    case 'pace': {
      const [mins, km] = a.split(/[\s,]+/).map(Number);
      if (!mins || !km) return 'Usage: .pace <minutes> <distanceKm>';
      const p = mins / km;
      return `🏃 Pace: ${Math.floor(p)}m ${Math.round((p % 1) * 60)}s / km`;
    }
    case 'aspect-fit': {
      const [origW, origH, targetW] = a.split(/[\s,]+/).map(Number);
      if (!origW || !origH || !targetW) return 'Usage: .aspect-fit <origW> <origH> <newW>';
      return `📐 Scaled size: ${targetW} x ${Math.round((origH / origW) * targetW)}`;
    }
    case 'passgen': {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
      const pwd = Array.from({ length: 16 }, () => chars[crypto.randomInt(0, chars.length)]).join('');
      return `🔑 ${pwd}`;
    }
    case 'pin-gen':
      return `🔢 ${String(crypto.randomInt(100000, 999999))}`;
    case 'budget-503020': {
      const inc = Number(a) || 50000;
      return `💵 Income ${inc}: Needs (50%) = ${(inc * 0.5).toFixed(0)} · Wants (30%) = ${(inc * 0.3).toFixed(0)} · Savings (20%) = ${(inc * 0.2).toFixed(0)}`;
    }
    case 'study-blocks': {
      const hrs = Number(a) || 3;
      return `⏰ ${hrs} hours = ${Math.floor((hrs * 60) / 30)} Pomodoro sprints (25m study + 5m break)`;
    }
    case 'd20': return `🎲 d20 rolled: ${crypto.randomInt(1, 21)}`;
    case 'd12': return `🎲 d12 rolled: ${crypto.randomInt(1, 13)}`;
    case 'd100': return `💯 d100 rolled: ${crypto.randomInt(1, 101)}`;
    case '8ball': {
      const ans = ['Yes, definitely!', 'Looking very likely!', 'Ask again shortly.', 'Better focus and try again.', 'Unlikely right now.', 'All signs point to yes!'];
      return `🎱 ${ans[crypto.randomInt(0, ans.length)]}`;
    }
    case 'truth': {
      const list = ['What is one skill you want to master this year?', 'What app do you open first every morning?', 'What is your proudest personal project?'];
      return `💬 Truth: ${list[crypto.randomInt(0, list.length)]}`;
    }
    case 'dare': {
      const list = ['Compliment someone in the group sincerely!', 'Share your favorite clean motivational quote!', 'Take a 2-minute stretch break right now!'];
      return `🔥 Dare: ${list[crypto.randomInt(0, list.length)]}`;
    }
    case 'word-scramble': {
      const word = (a || 'BUSHBRAIN').replace(/\s+/g, '').toUpperCase();
      const chars = word.split('');
      for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }
      return `🔤 Unscramble: ${chars.join(' ')} (${word.length} letters)`;
    }
    case 'anagram': {
      const [w1, w2] = a.split('|').map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, '').split('').sort().join(''));
      if (!w1 || !w2) return 'Usage: .anagram word1 | word2';
      return `🧩 ${w1 === w2 ? 'Yes, they are anagrams!' : 'No, not anagrams.'}`;
    }
    case 'palindrome': {
      const clean = (a || 'racecar').toLowerCase().replace(/[^a-z0-9]/g, '');
      return `🔁 "${a || 'racecar'}" is ${clean === clean.split('').reverse().join('') ? 'a palindrome!' : 'not a palindrome.'}`;
    }
    case 'math-sprint': {
      const x = crypto.randomInt(12, 99);
      const y = crypto.randomInt(11, 49);
      return `🧮 Quick challenge: What is ${x} + ${y} × 2? (Answer: ${x + y * 2})`;
    }
    case 'typing-prompt':
      return '⌨️ Type fast: "BWD-XMD powered by Bush builds reliable cyber-city tools in Kenya."';
    case 'hangman-word': {
      const words = ['CYBERCITY', 'TYPESCRIPT', 'NAIROBI', 'NEURAL', 'QUANTUM'];
      const w = words[crypto.randomInt(0, words.length)];
      return `🔤 Mystery word (${w.length} letters): ${w[0]} ${'_ '.repeat(w.length - 2)}${w[w.length - 1]}`;
    }
    case 'team-split': {
      const players = a.split(',').map((s) => s.trim()).filter(Boolean);
      if (players.length < 2) return 'Usage: .team-split Alice, Bob, Charlie, Dana';
      const mid = Math.ceil(players.length / 2);
      return `👥 Team A: ${players.slice(0, mid).join(', ')}\n👥 Team B: ${players.slice(mid).join(', ')}`;
    }
    case 'bingo-card': {
      const nums = Array.from({ length: 25 }, () => crypto.randomInt(1, 76));
      return `🎯 Bingo Picks: ${nums.join(' · ')}`;
    }
    case 'lotto-pick': {
      const set = new Set<number>();
      while (set.size < 6) set.add(crypto.randomInt(1, 50));
      return `🍀 Lucky 6: ${Array.from(set).sort((x, y) => x - y).join(' - ')}`;
    }
    case 'card-draw': {
      const suits = ['♠️', '♥️', '♦️', '♣️'];
      const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
      return `🃏 Drawn: ${ranks[crypto.randomInt(0, ranks.length)]}${suits[crypto.randomInt(0, suits.length)]}`;
    }
    case 'compliment': {
      const msgs = ['Your curiosity and consistency make you unstoppable! 🌟', 'Great minds build great systems — keep going! 💡', 'You bring awesome energy to the BWD-XMD community! 🤝'];
      return `💛 ${msgs[crypto.randomInt(0, msgs.length)]}`;
    }
    case 'world-clocks': {
      const zones = ['Africa/Nairobi', 'Europe/London', 'America/New_York', 'Asia/Tokyo'];
      return zones.map((tz) => `${tz}: ${new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeStyle: 'short' }).format(new Date())}`).join(' · ');
    }
    case 'leap-year': {
      const yr = Number(a) || new Date().getUTCFullYear();
      const leap = (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
      return `📆 ${yr} is ${leap ? 'a leap year (366 days)' : 'a standard year (365 days)'}.`;
    }
    case 'day-of-year': {
      const now = new Date();
      const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
      const day = Math.floor((now.getTime() - start.getTime()) / 86400000);
      return `🗓️ Day ${day} of ${now.getUTCFullYear()} · Week ${Math.ceil(day / 7)}`;
    }
    case 'lorem':
      return 'Cyber-city systems harmonize cloud telemetry, resilient APIs, and responsive typography for global mobile operators.';
    case 'mac-gen': {
      const bytes = Array.from({ length: 6 }, (_, i) => {
        let b = crypto.randomInt(0, 256);
        if (i === 0) b = (b | 0x02) & 0xfe;
        return b.toString(16).padStart(2, '0').toUpperCase();
      });
      return `🔌 ${bytes.join(':')}`;
    }
    case 'ipv4-check': {
      const m = a.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
      if (!m || m.slice(1).some((o) => Number(o) > 255)) return '🌐 Invalid IPv4 address.';
      const o1 = Number(m[1]);
      const o2 = Number(m[2]);
      const priv = o1 === 10 || o1 === 127 || (o1 === 172 && o2 >= 16 && o2 <= 31) || (o1 === 192 && o2 === 168);
      return `🌐 Valid IPv4 (${priv ? 'Private/Reserved Range' : 'Public Range'})`;
    }
    case 'cidr-info': {
      const prefix = Number(a.split('/')[1] || a);
      if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return 'Usage: .cidr-info 192.168.1.0/24';
      const hosts = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.pow(2, 32 - prefix) - 2;
      return `📡 /${prefix} subnet -> ${hosts.toLocaleString()} usable hosts`;
    }
    case 'semver':
      return /^\d+\.\d+\.\d+/.test(a) ? `🏷️ Valid SemVer: v${a}` : '🏷️ Provide SemVer like 2.0.1';
    case 'slug-list':
      return a.split(',').map((s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join(', ');
    case 'csv-json': {
      const lines = a.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) return 'Usage: .csv-json header1,header2\\nval1,val2';
      const headers = lines[0].split(',').map((h) => h.trim());
      const rows = lines.slice(1).map((l) => {
        const vals = l.split(',');
        return Object.fromEntries(headers.map((h, i) => [h, (vals[i] || '').trim()]));
      });
      return JSON.stringify(rows, null, 2);
    }
    case 'json-min':
      return JSON.stringify(JSON.parse(a || '{"ok":true}'));
    case 'chmod': {
      const code = (a || '755').replace(/[^0-7]/g, '').slice(0, 3);
      const map: Record<string, string> = { '7': 'rwx', '6': 'rw-', '5': 'r-x', '4': 'r--', '0': '---' };
      return `🔐 ${code} -> Owner: ${map[code[0]] || '---'} · Group: ${map[code[1]] || '---'} · Other: ${map[code[2]] || '---'}`;
    }
    case 'ascii-code':
      return Array.from(a || 'A').map((c) => `${c}:${c.charCodeAt(0)}`).join(' ');
    case 'escape-html':
      return (a || '<b>Hi</b>').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    case 'entropy-bits': {
      const len = a.length || 12;
      return `🎲 Length ${len} (~${(len * 5.9).toFixed(0)} bits assuming mixed alphanumeric+symbols)`;
    }
    case 'hash-hmac': {
      const [key, ...rest] = a.split('|');
      const msg = rest.join('|').trim();
      if (!key || !msg) return 'Usage: .hash-hmac <secretKey> | <message>';
      return `🔐 HMAC-SHA256: ${crypto.createHmac('sha256', key.trim()).update(msg).digest('hex')}`;
    }
    case 'token-rand':
      return `🎟️ ${crypto.randomBytes(32).toString('hex')}`;
    case 'url-decode-safe':
      return decodeURIComponent(a || 'hello%20bwd-xmd');
    case 'webhook-retry': {
      const retries = Math.min(8, Math.max(1, Number(a) || 5));
      return Array.from({ length: retries }, (_, i) => `Try ${i + 1}: wait ${Math.pow(2, i) * 5}s`).join(' · ');
    }
    case 'rate-limit': {
      const rpm = Number(a) || 90;
      return `🚦 ${rpm} req/min = ${(rpm / 60).toFixed(2)} req/sec`;
    }
    case 'batch-size': {
      const [total, size] = a.split(/[\s,]+/).map(Number);
      if (!total || !size) return 'Usage: .batch-size <totalItems> <chunkSize>';
      return `📦 ${total} items ÷ ${size} = ${Math.ceil(total / size)} batches`;
    }
    case 'sla-timer': {
      const hrs = Number(a) || 24;
      return `⏱️ +${hrs}h deadline: ${new Date(Date.now() + hrs * 3600000).toISOString()}`;
    }
    case 'gpa-calc': {
      const scores = a.split(/[\s,]+/).map(Number).filter(Number.isFinite);
      if (!scores.length) return 'Usage: .gpa-calc 80, 90, 75';
      const avg = scores.reduce((x, y) => x + y, 0) / scores.length;
      return `🎓 Average: ${avg.toFixed(2)}% (Approx GPA ${(avg / 25).toFixed(2)} / 4.0)`;
    }
    case 'coin-3': {
      const flips = [0, 1, 2].map(() => (crypto.randomInt(0, 2) === 0 ? 'Heads' : 'Tails'));
      const heads = flips.filter((f) => f === 'Heads').length;
      return `🪙 ${flips.join(' · ')} -> ${heads >= 2 ? 'Heads' : 'Tails'} wins (${heads}/3)`;
    }
    case 'spin-wheel': {
      const items = a.split(',').map((s) => s.trim()).filter(Boolean);
      if (items.length < 2) return 'Usage: .spin-wheel Option 1, Option 2, Option 3';
      return `🎡 Wheel landed on: *${items[crypto.randomInt(0, items.length)]}*`;
    }
    case 'rps-lizard': {
      const opts = ['rock', 'paper', 'scissors', 'lizard', 'spock'];
      const user = a.toLowerCase();
      if (!opts.includes(user)) return 'Usage: .rps-lizard <rock|paper|scissors|lizard|spock>';
      const bot = opts[crypto.randomInt(0, opts.length)];
      return `🦎 You: ${user} vs BWD-XMD: ${bot}${user === bot ? ' -> Draw!' : ''}`;
    }
    case 'utc-now':
      return `🌐 ${new Date().toISOString()}`;
    case 'char-count': {
      const upper = (a.match(/[A-Z]/g) || []).length;
      const lower = (a.match(/[a-z]/g) || []).length;
      const digits = (a.match(/\d/g) || []).length;
      return `🔤 Upper: ${upper} · Lower: ${lower} · Digits: ${digits} · Total: ${a.length}`;
    }
    default:
      return null;
  }
}

export function buildExpandedCommands(): BotCommandDefinition[] {
  const result: BotCommandDefinition[] = [];
  for (const group of CATEGORY_BLUEPRINTS) {
    for (const [name, emoji, topic, mode = 'ai'] of group.items) {
      const id = `cmd-exp-${name}`;
      if (mode === 'bridge') {
        result.push({
          id,
          name,
          emoji,
          aliases: [],
          category: group.category,
          description: topic,
          usage: `.${name} <input>`,
          example: `.${name}`,
          permission: 'subscribers',
          status: 'requires_config',
          requiresEnv: ['WHATSAPP_BRIDGE_URL'],
        });
        continue;
      }

      if (mode === 'text') {
        result.push({
          id,
          name,
          emoji,
          aliases: [],
          category: group.category,
          description: topic,
          usage: `.${name}`,
          example: `.${name}`,
          permission: 'public',
          status: 'working',
          handler: async (args) => ({
            ok: true,
            command: name,
            status: 'working',
            output: `${emoji} ${topic}${args ? `\nNote: ${args}` : ''} · BWD-XMD V2.0 (Powered by Bush)`,
          }),
        });
        continue;
      }

      if (mode === 'gen') {
        result.push({
          id,
          name,
          emoji,
          aliases: [],
          category: group.category,
          description: topic,
          usage: `.${name} <details>`,
          example: `.${name} BWD-XMD`,
          permission: 'public',
          status: 'working',
          handler: async (args) => ({
            ok: true,
            command: name,
            status: 'working',
            output: `${emoji} [${name.toUpperCase()}]\n${args || topic}\n— Generated by BWD-XMD V2.0`,
          }),
        });
        continue;
      }

      if (mode === 'calc') {
        result.push({
          id,
          name,
          emoji,
          aliases: [],
          category: group.category,
          description: topic,
          usage: `.${name} [input]`,
          example: `.${name}`,
          permission: 'public',
          status: 'working',
          handler: async (args) => {
            const out = computeDeterministic(name, args);
            return {
              ok: true,
              command: name,
              status: 'working',
              output: out || `${emoji} ${topic}`,
            };
          },
        });
        continue;
      }

      // AI-powered specialized handler via BUSH BRAIN
      result.push({
        id,
        name,
        emoji,
        aliases: [],
        category: group.category,
        description: topic,
        usage: `.${name} <prompt>`,
        example: `.${name} BWD-XMD`,
        permission: 'public',
        status: 'working',
        handler: async (args) => {
          const query = args.trim() || `Give a helpful example for "${topic}"`;
          const aiRes = await generateAiResponse({
            prompt: `Execute WhatsApp bot command .${name} (${topic}). User input: "${query}". Keep the response friendly, accurate, and concise for chat.`,
            systemInstruction:
              'You are BUSH BRAIN inside BWD-XMD V2.0 WhatsApp Bot. Only answer genuinely answerable questions reliably and concisely; never invent private or unknowable facts.',
          });
          return {
            ok: true,
            command: name,
            status: 'working',
            output: `${emoji} ${aiRes.text}`,
            data: { model: aiRes.model },
          };
        },
      });
    }
  }
  return result;
}
