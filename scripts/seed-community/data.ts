// Data pools for synthetic community generation. Combined combinatorially these give
// far more unique combinations than the 25,000 users we generate, so collisions in
// "feel" (not just name) are rare.

export const FIRST_NAMES = [
  // Broad international mix, since Conitibi is a global student platform.
  "Aarav","Aisha","Alejandro","Amara","Amir","Anaya","Andrei","Anika","Anton","Ariana",
  "Arjun","Aya","Bilal","Camila","Carlos","Chen","Chidi","Daniel","Daniela","David",
  "Diego","Dmitri","Elena","Emeka","Emily","Emma","Fatima","Felix","Gabriel","Grace",
  "Hana","Hassan","Ibrahim","Ingrid","Isabella","Ivan","Jack","Jamal","James","Javier",
  "Jia","Jin","Joao","John","Jose","Julia","Kai","Karim","Kavya","Kenji",
  "Khadija","Kofi","Laila","Lars","Lena","Leo","Liam","Lin","Lucas","Lucia",
  "Ludwig","Maha","Malak","Marco","Maria","Mariam","Mark","Mateus","Maya","Mei",
  "Michael","Mika","Mohammed","Naledi","Naomi","Nasrin","Nikolai","Nina","Noah","Nora",
  "Olga","Oliver","Olivia","Omar","Osman","Pablo","Priya","Rahul","Rafael","Ravi",
  "Rin","Ruth","Sabrina","Sakura","Sam","Sanjay","Sara","Sebastian","Sofia","Sophie",
  "Tariq","Thabo","Tobias","Tomas","Umar","Valentina","Victor","Vikram","Wei","Xin",
  "Yara","Yasmin","Yosef","Yuki","Yusuf","Zainab","Zara","Ziyi","Zoe","Zuri"
];

export const LAST_NAMES = [
  "Abara","Adeyemi","Akhtar","Almeida","Andersson","Bakr","Bello","Bianchi","Brandt","Castillo",
  "Chen","Choudhury","Costa","Diallo","Dubois","Eriksson","Fernandez","Garcia","Gomez","Haddad",
  "Haruna","Hassan","Hoffmann","Hussain","Ibrahim","Ivanov","Jansen","Jung","Kalu","Karimi",
  "Khan","Kim","Kovac","Kowalski","Kumar","Larsen","Lee","Li","Lindqvist","Liu",
  "Lopez","Martins","Mensah","Miller","Mora","Mueller","Nakamura","Nguyen","Nkosi","Novak",
  "Oduya","Ogunleye","Okafor","Okoro","Oliveira","Osei","Ostrowski","Park","Patel","Pereira",
  "Petrov","Popescu","Rahman","Rao","Reyes","Rossi","Sato","Schmidt","Shah","Silva",
  "Singh","Sun","Suzuki","Takahashi","Tanaka","Torres","Traore","Vidal","Wang","Weber",
  "Wong","Yamamoto","Yilmaz","Zhang","Zhao","Zhou"
];

export const COUNTRIES = [
  "United States","United Kingdom","Canada","India","Nigeria","China","Brazil","Germany",
  "France","South Korea","Japan","Mexico","Kenya","South Africa","Egypt","Turkey",
  "Indonesia","Vietnam","Philippines","Pakistan","Bangladesh","Ghana","Poland","Italy",
  "Spain","Netherlands","Sweden","UAE","Saudi Arabia","Israel","Argentina","Colombia",
  "Chile","Peru","Morocco","Ethiopia","Tanzania","Ukraine","Russia","Thailand"
];

export const MAJORS = [
  "Computer Science","Biology","Economics","Mechanical Engineering","Psychology",
  "Political Science","Mathematics","Chemistry","Physics","Business Administration",
  "English Literature","Electrical Engineering","Biomedical Engineering","Sociology",
  "Environmental Science","History","Finance","Data Science","Neuroscience",
  "International Relations","Philosophy","Chemical Engineering","Statistics",
  "Public Health","Architecture","Journalism","Art History","Linguistics",
  "Civil Engineering","Anthropology","Marketing","Film Studies","Music",
  "Materials Science","Astrophysics","Genetics","Cognitive Science","Urban Planning",
  "Graphic Design","Aerospace Engineering"
];

export const UNIVERSITIES = [
  "MIT","Stanford University","Harvard University","UC Berkeley","UCLA","Yale University",
  "Princeton University","Columbia University","University of Pennsylvania","Cornell University",
  "Duke University","Northwestern University","University of Michigan","NYU","Georgetown University",
  "Carnegie Mellon University","University of Toronto","McGill University","Imperial College London",
  "University of Oxford","University of Cambridge","LSE","University of Tokyo","National University of Singapore",
  "University of Melbourne","University of Sydney","ETH Zurich","TU Munich","Sciences Po",
  "IIT Bombay","IIT Delhi","University of Cape Town","University of São Paulo","Seoul National University",
  "Peking University","Tsinghua University","University of Hong Kong","KAIST","University of Waterloo",
  "Georgia Tech","University of Texas at Austin","University of Washington","UIUC","Purdue University"
];

/** Large, well-known-in-the-US pool for the university-channel expansion (current
 * students + alumni + applicants). Deliberately broader than UNIVERSITIES above:
 * flagship state schools, large public systems, more privates, LACs, tech schools. */
export const US_UNIVERSITIES_EXPANDED = [
  "MIT","Stanford University","Harvard University","UC Berkeley","UCLA","UC San Diego","UC Davis",
  "UC Irvine","UC Santa Barbara","UC Santa Cruz","UC Riverside","Yale University","Princeton University",
  "Columbia University","University of Pennsylvania","Cornell University","Dartmouth College","Brown University",
  "Duke University","Northwestern University","University of Michigan","NYU","Georgetown University",
  "Carnegie Mellon University","Georgia Tech","University of Texas at Austin","University of Washington",
  "UIUC","Purdue University","University of Wisconsin-Madison","Ohio State University","Penn State University",
  "Michigan State University","Texas A&M University","University of Florida","Florida State University",
  "University of Georgia","University of North Carolina at Chapel Hill","NC State University",
  "Virginia Tech","University of Virginia","Indiana University Bloomington","University of Illinois Chicago",
  "Arizona State University","University of Arizona","University of Colorado Boulder","University of Utah",
  "University of Oregon","Oregon State University","Washington State University","University of Minnesota",
  "University of Iowa","University of Kansas","University of Missouri","University of Nebraska-Lincoln",
  "Iowa State University","University of Tennessee","University of Kentucky","University of South Carolina",
  "Clemson University","University of Alabama","Auburn University","Louisiana State University",
  "University of Oklahoma","Oklahoma State University","Baylor University","Texas Tech University",
  "University of Houston","Southern Methodist University","Rice University","Boston University",
  "Boston College","Northeastern University","Tufts University","University of Miami",
  "University of Pittsburgh","Rutgers University","University of Maryland","University of Connecticut",
  "University of Massachusetts Amherst","Syracuse University","University of Rochester",
  "Case Western Reserve University","University of Notre Dame","Vanderbilt University",
  "Wake Forest University","Emory University","Tulane University","University of Richmond",
  "William & Mary","Villanova University","Fordham University","George Washington University",
  "American University","University of Denver","Santa Clara University","University of San Diego",
  "Loyola Marymount University","Pepperdine University","Baylor College","Colorado State University",
  "San Diego State University","San Jose State University","University of Central Florida",
  "Florida International University","University of Cincinnati","Kent State University",
  "Wayne State University","University of Buffalo","Stony Brook University","Binghamton University",
  "Drexel University","Temple University","Howard University","Morehouse College","Spelman College",
  "Williams College","Amherst College","Wellesley College","Swarthmore College","Pomona College",
  "Bowdoin College","Middlebury College","Colby College","Colgate University","Davidson College",
  "Hamilton College","Vassar College","Bates College","Carleton College","Grinnell College",
  "Oberlin College","Reed College","Smith College","Barnard College","Wesleyan University",
  "West Point","US Naval Academy","MIT Sloan","Caltech","Harvey Mudd College"
];

export const HIGH_SCHOOLS = [
  "Lincoln High School","Riverside Academy","St. Mary's College Prep","Central High",
  "Northgate International School","Greenwood High","Oakridge International","Delhi Public School",
  "The British School","Raffles Institution","Shanghai American School","Cairo American College"
];

/** Channel topics — "servers" the platform calls channels. Enough combinations for 200+ distinct names. */
export const CHANNEL_TOPIC_BASE = [
  "Computer Science","Pre-Med","Pre-Law","Engineering","Business & Finance","Psychology",
  "Creative Writing","Data Science & AI","Biology & Life Sciences","Economics","Mathematics",
  "Physics","Chemistry","Political Science & IR","Art & Design","Music Production",
  "Film & Media Studies","Environmental Science","Public Health","Robotics",
  "Entrepreneurship","Debate & Public Speaking","Photography","Architecture",
  "Neuroscience","Statistics & Analytics","Journalism","Philosophy","Sociology",
  "Game Development","Sports & Athletics","Mental Health Support","First-Gen Students",
  "International Students","Study Abroad","Scholarship Hunters","Gap Year Discussions",
  "Test Prep (SAT/ACT)","Essay Writing Help","Campus Life"
];
export const CHANNEL_SUFFIXES = [
  "Hub","Network","Circle","Collective","Community","Corner","Lounge","Society","Exchange","Forum"
];
export const CHANNEL_UNIVERSITY_TAGS = [
  "Ivy League","UC System","Top Engineering Schools","Liberal Arts Colleges","UK Universities",
  "Canadian Universities","Global Applicants","Southeast Asia","South Asia","Africa Region",
  "Latin America","Europe","Middle East"
];

/** Persona voice archetypes: govern tone, punctuation habits, and vocabulary tendency. Kept per-user for consistency. */
export type VoiceArchetype = {
  id: string;
  tone: "casual" | "formal" | "enthusiastic" | "dry" | "blunt" | "supportive" | "analytical";
  emojiRate: number; // 0-1 chance per message of appending an emoji
  slangRate: number; // 0-1 chance of using casual contractions/slang
  typoRate: number; // 0-1 chance of a minor typo/lowercase-start
  verbosity: "terse" | "medium" | "verbose";
  signaturePhrases: string[];
};

/** signaturePhrases are appended bare, as a trailing aside — every entry must read fine with
 * nothing after it. Fragment-style lead-ins ("the data suggests ___", "I would like to add
 * ___") read as an unfinished sentence when tacked on alone, so avoid those here. */
export const VOICE_ARCHETYPES: VoiceArchetype[] = [
  { id: "hype-freshman", tone: "enthusiastic", emojiRate: 0.6, slangRate: 0.7, typoRate: 0.3, verbosity: "terse",
    signaturePhrases: ["ngl", "lowkey", "this is huge", "not me", "the way i felt that"] },
  { id: "grinder", tone: "dry", emojiRate: 0.05, slangRate: 0.1, typoRate: 0.05, verbosity: "medium",
    signaturePhrases: ["at this point", "realistically", "worth noting", "in my experience"] },
  { id: "mentor-voice", tone: "supportive", emojiRate: 0.2, slangRate: 0.15, typoRate: 0.02, verbosity: "verbose",
    signaturePhrases: ["happy to help", "in my experience", "hope that helps a bit", "take this with a grain of salt"] },
  { id: "debater", tone: "blunt", emojiRate: 0.05, slangRate: 0.2, typoRate: 0.1, verbosity: "medium",
    signaturePhrases: ["respectfully disagree", "hard disagree", "just my two cents", "that's not quite right"] },
  { id: "wonk", tone: "analytical", emojiRate: 0.02, slangRate: 0.05, typoRate: 0.02, verbosity: "verbose",
    signaturePhrases: ["statistically speaking", "just going by the numbers", "on average at least", "for what its worth"] },
  { id: "chill-lurker", tone: "casual", emojiRate: 0.3, slangRate: 0.4, typoRate: 0.2, verbosity: "terse",
    signaturePhrases: ["honestly same", "real", "this", "felt this"] },
  { id: "formal-international", tone: "formal", emojiRate: 0.05, slangRate: 0.02, typoRate: 0.05, verbosity: "medium",
    signaturePhrases: ["in my case", "from my perspective", "if that makes sense", "kindly noted"] },
  { id: "class-clown", tone: "enthusiastic", emojiRate: 0.5, slangRate: 0.5, typoRate: 0.25, verbosity: "terse",
    signaturePhrases: ["lol", "im dead", "the audacity", "not me typing this at 2am"] },
];

export const EMOJIS = ["😂","🔥","💀","🙏","😅","👀","💯","🥲","😭","✨","🎉","👍","🤔","😬","💪"];

export const ACHIEVEMENT_POOL = [
  "National Merit Finalist","Regional Science Fair Winner","Varsity Team Captain",
  "Published research in undergrad journal","Founded a student nonprofit","Eagle Scout",
  "State Debate Champion","AP Scholar with Distinction","Hackathon winner",
  "First-generation college student","Model UN Best Delegate","Piano performance diploma",
  "Volunteer 500+ hours","Started a small business","All-State Orchestra",
  "Coding bootcamp graduate","Youth city council member","Internship at a local startup"
];
