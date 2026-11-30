// One source of truth for theme identity across the site: label (as emitted by
// pipeline/taxonomy.py), URL slug, color and a one-line description. Colors are
// spread around the hue wheel at similar darkness so they stay distinguishable
// and meet 3:1 non-text contrast on the light surfaces.

export type ThemeInfo = { label: string; slug: string; color: string; description: string };

export function topicSlug(label: string) {
  return label.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

const theme = (label: string, color: string, description: string): ThemeInfo => ({ label, slug: topicSlug(label), color, description });

export const THEMES: ThemeInfo[] = [
  theme("Vision", "#2a62b0", "How visual systems, biological and artificial, represent objects, scenes, faces and eye movements."),
  theme("Perception", "#137a96", "Sensory inference beyond vision: multisensory integration, psychophysics, timing and predictive processing."),
  theme("Naturalistic encoding/decoding", "#24806f", "Modelling brain responses to movies, stories and other real-world stimuli with encoding and decoding models."),
  theme("Neural population geometry & dynamics", "#327a46", "Population codes, representational geometry, manifolds, circuits and the dynamics of neural activity."),
  theme("Spatial cognition & navigation", "#55761b", "Cognitive maps, grid and place cells, path integration and how minds navigate space."),
  theme("Reinforcement learning", "#7b6a10", "Learning from reward: prediction errors, exploration, planning and model-based versus model-free control."),
  theme("Decision-making and metacognition", "#a3580f", "Perceptual and value-based choice, evidence accumulation, confidence and metacognition."),
  theme("Motor control & planning", "#b1461f", "Movement, sensorimotor control, motor learning and action planning."),
  theme("Clinical / computational psychiatry", "#b23a3a", "Computational approaches to psychiatric and neurological conditions and clinical populations."),
  theme("AI, LLM, & neural networks", "#ad3566", "Deep networks, language models and other AI systems, as models of cognition and the brain."),
  theme("Social cognition & theory of mind", "#9b3f8c", "Reasoning about other minds, emotion, cooperation and social learning."),
  theme("Language/auditory neuroscience", "#7b48ad", "Speech, language, semantics, syntax, music and auditory processing."),
  theme("Memory", "#5450b5", "Episodic and working memory, replay and consolidation, schemas and knowledge structures."),
  theme("Attention & cognitive control / executive function", "#3c5d9e", "Selective attention, working-memory control, task switching and cognitive effort."),
  theme("Development & individual differences", "#8a5a33", "Infant and child development, ageing and differences between individuals."),
  theme("Methods and theory", "#536173", "Modelling frameworks, statistics, Bayesian methods, tools, datasets and formal theory."),
];

export const UNCLASSIFIED_COLOR = "#6b7584";
export const themeByLabel = new Map(THEMES.map((item) => [item.label, item]));

// Short names for tight spaces (network labels, list meta lines); the full label stays everywhere else.
const SHORT: Record<string, string> = {
  "Naturalistic encoding/decoding": "Encoding & decoding",
  "Neural population geometry & dynamics": "Population dynamics",
  "Spatial cognition & navigation": "Navigation",
  "Decision-making and metacognition": "Decision-making",
  "Motor control & planning": "Motor control",
  "Clinical / computational psychiatry": "Psychiatry",
  "AI, LLM, & neural networks": "AI & neural networks",
  "Social cognition & theory of mind": "Social cognition",
  "Language/auditory neuroscience": "Language & audition",
  "Attention & cognitive control / executive function": "Attention & control",
  "Development & individual differences": "Development",
  "Methods and theory": "Methods & theory",
};
export const shortTheme = (label: string) => SHORT[label] || label;
