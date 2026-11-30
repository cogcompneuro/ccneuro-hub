"""Version-controlled tag taxonomy for CCN Hub discovery tags.

Phrase syntax: matching is case-insensitive on word boundaries, hyphens are
treated as spaces, a plain phrase also matches its "s"/"es" plural, and a
trailing ``*`` matches any word continuation (``hippocamp*`` -> hippocampal).
Avoid generic words that appear in most abstracts (method, theory, cortex,
object, information, action, word); prefer specific multi-word phrases.
"""

from __future__ import annotations

TAXONOMY_VERSION = "taxonomy/v2"
UNCLASSIFIED = "Unclassified"

AI = "AI, LLM, & neural networks"
ATTENTION = "Attention & cognitive control / executive function"
CLINICAL = "Clinical / computational psychiatry"
DECISION = "Decision-making and metacognition"
DEVELOPMENT = "Development & individual differences"
LANGUAGE = "Language/auditory neuroscience"
MEMORY = "Memory"
METHODS = "Methods and theory"
MOTOR = "Motor control & planning"
NATURALISTIC = "Naturalistic encoding/decoding"
POPULATION = "Neural population geometry & dynamics"
PERCEPTION = "Perception"
RL = "Reinforcement learning"
SOCIAL = "Social cognition & theory of mind"
SPATIAL = "Spatial cognition & navigation"
VISION = "Vision"

THEMES: dict[str, tuple[str, ...]] = {
    AI: ("artificial intelligence", "ai", "deep learning", "deep neural network", "deep network", "artificial neural network", "neural network",
         "language model", "large language model", "llm", "transformer", "machine learning", "convolutional", "cnn", "dnn", "dcnn",
         "recurrent neural network", "rnn", "self supervised", "foundation model", "gpt*", "generative model", "diffusion model", "artificial agent"),
    ATTENTION: ("attention", "attentional", "cognitive control", "executive function", "working memory", "task switching", "inhibitory control",
                "stroop", "flanker", "cognitive effort", "mental effort", "proactive control", "distractor*", "multitask*", "conflict monitoring"),
    CLINICAL: ("psychiatr*", "computational psychiatry", "depression", "depressive", "anxiety", "autis*", "schizophreni*", "psychosis", "psychotic",
               "bipolar", "adhd", "obsessive compulsive", "ocd", "mental health", "mental illness", "patient", "clinical", "disorder",
               "parkinson*", "alzheimer*", "dementia", "addiction", "substance use", "alcohol", "suicid*"),
    DECISION: ("decision making", "decision", "choice", "metacogn*", "confidence", "evidence accumulation", "drift diffusion", "ddm",
               "value based", "subjective value", "deliberation", "intertemporal", "delay discounting", "sequential sampling",
               "speed accuracy", "risky", "economic choice"),
    DEVELOPMENT: ("developmental", "cognitive development", "child*", "infan*", "toddler*", "adolescen*", "aging", "ageing", "older adults",
                  "lifespan", "individual difference*", "personality"),
    LANGUAGE: ("language", "linguistic*", "speech", "semantic", "sentence*", "syntax", "syntactic", "phonem*", "phonolog*", "auditory",
               "hearing", "music*", "lexical", "reading", "spoken", "comprehension", "pitch", "prosod*", "vocal*"),
    MEMORY: ("memory", "memories", "remember*", "recall", "recognition memory", "hippocamp*", "episodic", "mnemonic", "forget*",
             "consolidat*", "replay", "engram", "recollection", "familiarity", "memorab*",
             # Learning & knowledge structures (grouped with memory by CCN 2026)
             "compositional generalization", "compositional generalisation", "curricul*", "category learning", "concept learning",
             "rule learning", "structure learning", "schema*", "statistical learning"),
    METHODS: ("model comparison", "model fitting", "parameter recovery", "toolbox", "software", "python package", "open source", "benchmark*",
              "representational similarity analysis", "rsa", "information theor*", "mutual information", "normative model*", "formal theory",
              "mathematical", "analytically tractable", "simulation based inference", "variational inference", "methodolog*", "reproducib*",
              "open science", "statistical method*", "model selection", "hierarchical bayesian", "bayesian", "normative",
              # Generic terms: below THEME_MIN_SCORE unless repeated or in the title/keywords.
              "theory", "theories", "theoretical", "method", "algorithm", "metric", "estimator", "toolkit", "analysis pipeline"),
    MOTOR: ("motor", "movement", "reaching", "sensorimotor", "locomot*", "grasp*", "kinematic*", "muscle*", "motor learning", "motor control",
            "action selection", "action planning", "limb", "posture", "gait", "hand movement"),
    NATURALISTIC: ("naturalistic", "encoding model", "decoding", "decoder", "movie", "film", "real world", "narrative", "natural stimuli",
                   "ecological*", "video", "podcast*", "story", "stories", "brain decoding", "neural decoding", "voxelwise", "brain score"),
    POPULATION: ("neural population", "population coding", "population activity", "population code", "representational geometry", "geometry",
                 "geometric", "manifold", "neural dynamics", "dynamical system", "attractor", "low dimensional", "dimensionality",
                 "latent dynamics", "neural trajectories", "neural state", "state space", "latent space", "mixed selectivity",
                 "neural coding", "neural code", "disentangl*", "brain network", "functional connectivity", "connectivity",
                 "connectome*", "network dynamics", "spiking network", "spiking neural network", "neural circuit", "circuit",
                 "excitatory", "inhibitory", "e i balance", "synaptic", "plasticity", "firing rate", "tuning curve",
                 "neural variability", "single neuron", "neural activity"),
    PERCEPTION: ("perception", "perceptual", "percept", "perceive*", "sensory", "multisensory", "psychophysic*", "illusion", "tactile",
                 "touch", "somatosens*", "olfact*", "odor*", "odour*", "gustat*", "time perception", "interval timing",
                 "predictive coding", "predictive processing", "contrast sensitivity", "detection threshold"),
    RL: ("reinforcement learning", "reward", "prediction error", "policy", "policies", "value learning", "exploration", "explore exploit",
         "q learning", "temporal difference", "dopamin*", "model based", "model free", "successor representation", "bandit", "foraging",
         "planning", "credit assignment", "instrumental", "pavlovian", "habit*", "punishment"),
    SOCIAL: ("social", "theory of mind", "mentaliz*", "mentalis*", "emotion*", "interpersonal", "cooperat*", "empathy", "moral*", "fairness",
             "trust", "imitation", "joint action", "conspecific*", "facial expression", "other agents"),
    SPATIAL: ("spatial navigation", "navigat*", "cognitive map", "grid cell", "place cell", "head direction", "path integration",
              "spatial memory", "spatial cognition", "wayfinding", "entorhinal", "allocentric", "egocentric", "spatial representation"),
    VISION: ("vision", "visual", "visually", "image", "object recognition", "object perception", "visual object", "object categor*", "scene",
             "retina*", "gaze", "eye movement", "saccad*", "fixation", "v1", "v4", "inferotemporal", "it cortex", "ventral stream",
             "visual cortex", "occipital", "natural images", "colour", "color", "texture", "face", "faces"),
}

# Fine-grained subtopics (tertiary tags). Each belongs to exactly one parent theme.
SUBTOPICS: dict[str, tuple[str, tuple[str, ...]]] = {
    "Large language models": (AI, ("large language model", "language model", "llm", "gpt*", "chatgpt")),
    "Transformers & attention models": (AI, ("transformer", "vision transformer", "self attention")),
    "Convolutional networks": (AI, ("convolutional", "cnn", "dcnn", "resnet", "alexnet", "vgg")),
    "Recurrent networks": (AI, ("recurrent neural network", "rnn", "lstm", "gru")),
    "Self-supervised & representation learning": (AI, ("self supervised", "representation learning", "contrastive learning", "unsupervised learning")),
    "Generative models": (AI, ("generative model", "diffusion model", "variational autoencoder", "vae", "gan", "generative adversarial")),
    "Brain–model alignment": (AI, ("brain model alignment", "representational alignment", "brain alignment", "brain score", "model brain comparison",
                                   "neural predictivity", "brain like", "human model alignment")),
    "Interpretability": (AI, ("interpretab*", "explainab*", "mechanistic interpretability", "probing")),
    "Working memory": (ATTENTION, ("working memory", "short term memory", "visual working memory")),
    "Task switching & multitasking": (ATTENTION, ("task switching", "multitask*", "task set", "cognitive flexibility")),
    "Cognitive effort & control allocation": (ATTENTION, ("cognitive effort", "mental effort", "control allocation", "expected value of control")),
    "Selective attention": (ATTENTION, ("selective attention", "visual attention", "spatial attention", "feature based attention", "attentional selection")),
    "Mood & anxiety": (CLINICAL, ("depression", "depressive", "anxiety", "mood", "anhedonia")),
    "Autism & neurodevelopment": (CLINICAL, ("autis*", "adhd", "neurodevelopmental")),
    "Psychosis & schizophrenia": (CLINICAL, ("schizophreni*", "psychosis", "psychotic", "hallucinat*", "delusion*")),
    "Neurological disease": (CLINICAL, ("parkinson*", "alzheimer*", "dementia", "stroke", "lesion patient")),
    "Perceptual decision-making": (DECISION, ("perceptual decision*", "evidence accumulation", "drift diffusion", "ddm", "sequential sampling")),
    "Value-based choice": (DECISION, ("value based", "subjective value", "economic choice", "delay discounting", "intertemporal", "risky choice")),
    "Metacognition & confidence": (DECISION, ("metacogn*", "confidence", "self monitoring", "error monitoring")),
    "Infant & child development": (DEVELOPMENT, ("infan*", "child*", "toddler*", "cognitive development")),
    "Aging": (DEVELOPMENT, ("aging", "ageing", "older adults")),
    "Individual differences": (DEVELOPMENT, ("individual difference*", "personality", "inter individual")),
    "Speech perception": (LANGUAGE, ("speech perception", "speech", "phonem*", "spoken")),
    "Semantics & meaning": (LANGUAGE, ("semantic", "meaning", "concept representation*", "word embedding")),
    "Syntax & sentence processing": (LANGUAGE, ("syntax", "syntactic", "sentence processing", "grammar*", "surprisal")),
    "Music & auditory scenes": (LANGUAGE, ("music*", "auditory scene", "pitch", "melod*")),
    "Episodic memory": (MEMORY, ("episodic", "event memory", "autobiographical", "recollection")),
    "Hippocampal replay & consolidation": (MEMORY, ("replay", "consolidat*", "sharp wave", "sleep")),
    "Schemas & knowledge structures": (MEMORY, ("schema*", "knowledge structure*", "relational memory", "structure learning", "concept learning")),
    "Bayesian modeling": (METHODS, ("bayesian", "bayes optimal", "probabilistic model*", "hierarchical bayesian")),
    "Representational similarity analysis": (METHODS, ("representational similarity analysis", "rsa", "representational dissimilarity")),
    "Model comparison & fitting": (METHODS, ("model comparison", "model fitting", "parameter recovery", "model selection", "simulation based inference")),
    "Tools, datasets & benchmarks": (METHODS, ("toolbox", "software", "python package", "open source", "benchmark*", "open dataset", "large scale dataset")),
    "Information theory": (METHODS, ("information theor*", "mutual information", "entropy", "efficient coding")),
    "Motor learning & adaptation": (MOTOR, ("motor learning", "motor adaptation", "visuomotor adaptation", "skill learning", "sequence learning")),
    "Sensorimotor control": (MOTOR, ("sensorimotor", "reaching", "motor control", "optimal feedback control", "grasp*")),
    "Encoding models": (NATURALISTIC, ("encoding model", "voxelwise", "linear encoding", "neural predictivity")),
    "Neural decoding": (NATURALISTIC, ("decoding", "decoder", "brain decoding", "mvpa", "multivariate pattern")),
    "Naturalistic stimuli": (NATURALISTIC, ("naturalistic", "movie", "film", "narrative", "podcast*", "natural stimuli", "video")),
    "Representational geometry & manifolds": (POPULATION, ("representational geometry", "manifold", "geometry", "low dimensional", "dimensionality")),
    "Neural dynamics & attractors": (POPULATION, ("neural dynamics", "dynamical system", "attractor", "latent dynamics", "neural trajectories")),
    "Oscillations & rhythms": (POPULATION, ("oscillat*", "theta", "gamma band", "alpha band", "beta band", "rhythm*", "phase coupling")),
    "Predictive processing": (PERCEPTION, ("predictive coding", "predictive processing", "prediction error", "expectation suppression", "surprise")),
    "Multisensory integration": (PERCEPTION, ("multisensory", "cross modal", "crossmodal", "audiovisual", "cue integration", "cue combination")),
    "Psychophysics": (PERCEPTION, ("psychophysic*", "detection threshold", "contrast sensitivity", "discrimination threshold")),
    "Time perception": (PERCEPTION, ("time perception", "interval timing", "temporal expectation", "duration")),
    "Model-based vs model-free RL": (RL, ("model based", "model free", "successor representation", "planning")),
    "Exploration & exploitation": (RL, ("exploration", "explore exploit", "bandit", "foraging", "curiosity", "information seeking")),
    "Dopamine & reward prediction error": (RL, ("dopamin*", "reward prediction error", "prediction error", "temporal difference")),
    "Theory of mind": (SOCIAL, ("theory of mind", "mentaliz*", "mentalis*", "belief inference", "intention inference", "inverse planning")),
    "Emotion & affect": (SOCIAL, ("emotion*", "affective", "facial expression", "valence", "arousal")),
    "Cooperation & social learning": (SOCIAL, ("cooperat*", "social learning", "trust", "fairness", "imitation", "joint action")),
    "Cognitive maps": (SPATIAL, ("cognitive map", "relational structure", "abstract space", "conceptual space")),
    "Grid & place cells": (SPATIAL, ("grid cell", "place cell", "head direction", "entorhinal", "path integration")),
    "Object recognition": (VISION, ("object recognition", "object categor*", "core object recognition", "object perception", "visual object")),
    "Scene perception": (VISION, ("scene", "natural scene*", "scene perception", "scene categor*")),
    "Face perception": (VISION, ("face", "faces", "face perception", "face recognition", "fusiform face")),
    "Eye movements & active vision": (VISION, ("eye movement", "saccad*", "gaze", "fixation", "active vision", "visual search")),
    "Ventral stream & visual cortex": (VISION, ("ventral stream", "visual cortex", "inferotemporal", "it cortex", "v1", "v4", "ventral visual", "ventral pathway")),
}

# Official CCN topic areas (normalized: lowercase, "&" -> "and", punctuation
# removed) mapped to candidate themes. The first candidate is the area's core
# theme; later candidates are themes the area explicitly also covers.
CCN_TOPIC_AREAS: dict[str, tuple[str, ...]] = {
    # 2025
    "visual processing and computational vision": (VISION, PERCEPTION, AI),
    "reward value and social decision making": (DECISION, RL, SOCIAL),
    "memory spatial cognition and skill learning": (MEMORY, SPATIAL, MOTOR),
    "predictive processing and cognitive control": (ATTENTION, PERCEPTION),
    "language and communication": (LANGUAGE, SOCIAL),
    "object recognition and visual attention": (VISION, ATTENTION),
    "brain networks and neural dynamics": (POPULATION, METHODS),
    "methods and computational tools": (METHODS,),
    # 2026
    "methods tools theory and neural coding": (METHODS, POPULATION),
    "memory learning and knowledge structures": (MEMORY, RL, SPATIAL),
    "computational models of vision and visual cortex": (VISION, AI, NATURALISTIC),
    "decision making cognitive control and event cognition": (DECISION, ATTENTION, MEMORY),
    "development individual differences and clinical populations": (DEVELOPMENT, CLINICAL),
    "auditory speech and language processing": (LANGUAGE,),
}

COGNITIVE_SCIENCE = "Cognitive science"
NEUROSCIENCE = "Neuroscience"
ARTIFICIAL_INTELLIGENCE = "Artificial intelligence"

# 2017 used the three CCN disciplines as topic areas; they inform the
# discipline mix rather than a research theme.
CCN_DISCIPLINE_AREAS: dict[str, str] = {
    "cognitive science": COGNITIVE_SCIENCE,
    "neuroscience": NEUROSCIENCE,
    "artificial intelligence": ARTIFICIAL_INTELLIGENCE,
}

DISCIPLINES: dict[str, tuple[str, ...]] = {
    COGNITIVE_SCIENCE: ("participant", "behavior", "behaviour", "behavioral", "behavioural", "psychophysic*", "reaction time",
                        "response time", "human subjects", "online experiment", "questionnaire", "judgment", "judgement",
                        "cognitive model*", "computational model of behavior", "children", "infants", "psycholog*"),
    NEUROSCIENCE: ("fmri", "eeg", "meg", "ecog", "ieeg", "intracranial", "neuron", "neuronal", "neural recording", "electrophysiolog*",
                   "single unit", "spike", "spiking", "calcium imaging", "two photon", "cortex", "cortical", "hippocamp*", "brain",
                   "bold", "mice", "mouse", "rodent*", "rat", "monkey*", "macaque*", "primate*", "dopamin*", "lesion"),
    ARTIFICIAL_INTELLIGENCE: ("deep learning", "deep neural network", "artificial neural network", "neural network", "transformer",
                              "language model", "llm", "machine learning", "convolutional", "self supervised", "trained network",
                              "training", "benchmark*", "artificial agent", "ai", "gpt*", "reinforcement learning agent"),
}
