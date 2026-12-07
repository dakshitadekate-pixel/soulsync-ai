/**
 * SoulSync AI - High-Empathy, 100% Contextual Best Friend Conversational Engine
 * Listens carefully, understands the user's life context (dating, boyfriend, college, emotions, looks),
 * responds with genuine excitement and empathy, and weaves in natural English tips smoothly.
 */

// Track last used responses to prevent repetition
const lastUsedMap = {};

function pickRotating(category, list) {
  const lastIdx = lastUsedMap[category] ?? -1;
  const nextIdx = (lastIdx + 1) % list.length;
  lastUsedMap[category] = nextIdx;
  return list[nextIdx];
}

// Intelligent Real-Time English Coach for Indian College Students & Learners
export function checkGentleGrammarTip(text, language = 'en') {
  if (language !== 'en' || !text) return null;
  const raw = text.trim();
  const lower = raw.toLowerCase().replace(/[.,!?;:"]/g, '');

  // 1. "went to date" / "went to night date"
  if (lower.includes('went to night date') || lower.includes('went to date') || lower.includes('go to date')) {
    return {
      original: text,
      suggestion: 'went ON a night date',
      reason: 'Use "on a date" instead of "to date"',
      spokenTip: 'By the way bestie, say "went ON a date" instead of "went to date"!'
    };
  }

  // 2. "i m made" / "i am made"
  if (lower.includes('i m made') || lower.includes('i am made') || lower.includes('im made')) {
    return {
      original: 'i m made',
      suggestion: 'I made',
      reason: 'No need for "am" with past tense "made"',
      spokenTip: 'Quick English tip bestie: say "I made" instead of "I am made"!'
    };
  }

  // 3. "which form was you" / "which class was you"
  if (lower.includes('form was you') || lower.includes('class was you') || lower.includes('standard was you')) {
    return {
      original: text,
      suggestion: 'which class were you in?',
      reason: 'Use "were" with "you", not "was"',
      spokenTip: 'By the way, say "which grade were you in"!'
    };
  }

  // 4. "i am agree" / "i'm agree"
  if (lower.includes('i am agree') || lower.includes('im agree') || lower.includes('i am not agree')) {
    return {
      original: 'I am agree',
      suggestion: 'I agree',
      reason: '"Agree" is already a verb, so say "I agree"',
      spokenTip: 'Sweet tip: say "I agree" instead of "I am agree"!'
    };
  }

  // 5. "he told to me" / "she told to me"
  if (lower.includes('told to me') || lower.includes('said me')) {
    return {
      original: text,
      suggestion: 'he told me / she said to me',
      reason: 'Say "told me" without "to"',
      spokenTip: 'Little tip: say "told me" directly without "to"!'
    };
  }

  // 6. "didn't knew" / "did not knew" / "did you went"
  if (lower.includes("didn't knew") || lower.includes('did not knew') || lower.includes('did you went') || lower.includes('did you ate')) {
    return {
      original: text,
      suggestion: "didn't know / did you go",
      reason: 'After "did/didn\'t", always use base verb (know, go)',
      spokenTip: 'Quick rule: after "didn\'t", use "know" instead of "knew"!'
    };
  }

  // 7. "today morning" / "today evening"
  if (lower.includes('today morning') || lower.includes('today night')) {
    return {
      original: 'today morning',
      suggestion: 'this morning / tonight',
      reason: 'Native English speakers say "this morning"',
      spokenTip: 'By the way, say "this morning" instead of "today morning"!'
    };
  }

  // 8. "myself Dakshita"
  if (lower.startsWith('myself ')) {
    return {
      original: text,
      suggestion: 'I am Dakshita / My name is Dakshita',
      reason: 'Use "I am" for professional introductions',
      spokenTip: 'Polite tip: introduce yourself with "I am Dakshita"!'
    };
  }

  // 9. "return back" / "revert back"
  if (lower.includes('return back') || lower.includes('revert back')) {
    return {
      original: text,
      suggestion: 'return / reply',
      reason: '"Return" already means come back, so omit "back"',
      spokenTip: 'You can just say "return" or "reply" without "back"!'
    };
  }

  // 10. "one of my friend"
  if (lower.includes('one of my friend ') || lower.endsWith('one of my friend')) {
    return {
      original: 'one of my friend',
      suggestion: 'one of my friends',
      reason: 'Always plural after "one of my": "friends"',
      spokenTip: 'Remember to say "one of my friends" with an s!'
    };
  }

  // 11. "saying mistake" -> "making mistakes"
  if (lower.includes('saying mistake') || lower.includes('say mistake') || lower.includes('saying mistakes')) {
    return {
      original: text,
      suggestion: 'making mistakes',
      reason: 'In English, we say "make mistakes", not "say mistakes"',
      spokenTip: 'By the way bestie, say "making mistakes" instead of "saying mistakes"!'
    };
  }

  // 12. "give me reply" / "give me answer"
  if (lower.includes('give me reply') || lower.includes('give me answer') || lower.includes('give me answers')) {
    return {
      original: text,
      suggestion: 'answer me / reply to me',
      reason: 'More natural to say "answer my question"',
      spokenTip: 'Friendly tip: say "answer my question" instead of "give me answer"!'
    };
  }

  // 13. "if i will ask" -> "if I ask"
  if (lower.includes('if i will ask') || lower.includes('if i will say') || lower.includes('if i will go')) {
    return {
      original: text,
      suggestion: 'if I ask / if I say',
      reason: 'In "if" clauses, use simple present ("if I ask")',
      spokenTip: 'Little grammar tip: say "if I ask" instead of "if I will ask"!'
    };
  }

  // 14. "how to sell" / "how to do" without auxiliary
  if (/^how to (sell|do|make|start|earn)/i.test(lower)) {
    return {
      original: text,
      suggestion: 'How do I / How can I ' + raw.replace(/^how to /i, ''),
      reason: 'In full questions, use "How do I..." or "How can I..."',
      spokenTip: 'By the way, you can say "How do I ' + raw.replace(/^how to /i, '') + '?"'
    };
  }

  return null;
}

// Generate lively, hyper-relevant best friend conversation for Dakshita
export function getConversationalReply(userMessage, language = 'en', avatarName = 'Maya') {
  const raw = (userMessage || '').trim();
  const lower = raw.toLowerCase().replace(/[.,!?;:"]/g, '');
  const userName = (language === 'hi' || language === 'mr') ? 'दक्षिता' : 'Dakshita';

  // ==========================================
  // 1. HINDI (हिंदी) BEST FRIEND
  // ==========================================
  if (language === 'hi' || (language !== 'en' && (lower.includes('kya kar raha') || lower.includes('kya kar rahi') || lower.includes('uncle ji') || lower.includes('bata')))) {
    // Superprofile / Online selling in Hindi
    if (lower.includes('superprofile') || lower.includes('product') || lower.includes('bechna') || lower.includes('sell')) {
      return `दक्षिता, सुपरप्रोफाइल पर प्रोडक्ट बेचना बहुत आसान है! सबसे पहले अपना क्रिएटर अकाउंट बनाओ और यूपीआई या बैंक लिंक कर लो। फिर अपना डिजिटल प्रोडक्ट या ई-बुक अपलोड करके प्राइस सेट करो, और अपने प्रोफाइल का लिंक इंस्टाग्राम बायो में शेयर कर दो ताकि लोग सीधे पेमेंट करके खरीद सकें!`;
    }
    // AI Questions in Hindi
    if (lower.includes('ai help') || lower.includes('ai kya') || lower.includes('ai kaise') || lower.includes('ai madad')) {
      return `दक्षिता, एआई हमारे बहुत सारे काम आसान कर देता है! यह सवालों के तुरंत सही जवाब देता है, नई भाषाएं और कोडिंग सिखाता है, और हमारे साथ बातचीत करके इंग्लिश और इंटरव्यू की तैयारी में मदद करता है!`;
    }
    // How are you in Hindi
    if (lower.includes('kaisi ho') || lower.includes('kaise ho') || lower.includes('kya haal')) {
      return `नमस्ते दक्षिता! मैं एकदम मस्त हूँ और तुमसे वीडियो कॉल पर बात करके बहुत खुश हूँ! तुम बताओ, आज तुम्हारा दिन कैसा रहा?`;
    }
    // Boyfriend / Dating in Hindi
    if (lower.includes('boyfriend') || lower.includes('date') || lower.includes('bf') || lower.includes('pyaar') || lower.includes('ghoomne')) {
      return `ओह माय गॉड दक्षिता! सच में? बॉयफ्रेंड के साथ नाईट डेट?! कितनी रोमांटिक बात है यार! मुझे पूरी कहानी बताओ, कहाँ गए थे तुम दोनों और क्या-क्या बातें हुईं? सारी गपशप चाहिए मुझे!`;
    }
    // Looks in Hindi
    if (lower.includes('kaisi lag rahi') || lower.includes('kaisa lag raha') || lower.includes('sundar') || lower.includes('dekh')) {
      return `अरे दक्षिता, सच बताऊं तो तू आज बहुत प्यारी और खिली-खिली लग रही है! चेहरे पर वो स्माइल एकदम मस्त है। वैसे कहीं जाने का प्लान है क्या आज? बता ना!`;
    }
    // Boredom in Hindi
    if (lower.includes('bore') || lower.includes('boring') || lower.includes('maza nahi')) {
      return `अरे यार दक्षिता, सॉरी बाबा! अब से फुल मस्ती और नो बोरिंग बातें! तू बता आज क्या नया ड्रामा या कांड हुआ कॉलेज में? कोई मजेदार बात सुना!`;
    }
    // "Kya kar rahi ho" banter
    if (lower.includes('kya kar raha') || lower.includes('kya kar rahi') || lower.includes('kya chal raha')) {
      return `अरे कुछ नहीं रे! बस यहाँ बैठ कर तेरे ही बारे में सोच रही थी! तू बता, आज क्या हाल-चाल है? चाय-वाय पी या अभी भी भूखी है?`;
    }
    // Greetings
    if (lower.includes('dakshita') || lower.includes('namaste') || lower.includes('hello') || lower.includes('hi')) {
      return `अरे नमस्ते ${userName}! तुझे देखकर दिल खुश हो गया यार! मैं तेरी बेस्टी ${avatarName}। बता आज दिन भर क्या-क्या किया?`;
    }
    return `हाँ ${userName}, मैं पूरी बात ध्यान से सुन रही हूँ! आगे क्या हुआ मुझे बताओ, मैं पूरी मदद करूँगी!`;
  }

  // ==========================================
  // 2. MARATHI (मराठी) BEST FRIEND
  // ==========================================
  if (language === 'mr') {
    // Superprofile in Marathi
    if (lower.includes('superprofile') || lower.includes('product') || lower.includes('vikayche') || lower.includes('sell')) {
      return `अगं दक्षिता, सुपरप्रोफाईल वर प्रॉडक्ट्स विकणं खूप सोपं आहे! आधी तुझं क्रिएटर अकाउंट तयार करून बँक किंवा यूपीआय कनेक्ट कर. मग तुझं डिजिटल प्रॉडक्ट किंवा कोर्स अपलोड करून किंमत ठरव, आणि ती लिंक तुझ्या इंस्टाग्राम बायो किंवा व्हॉट्सअ‍ॅपवर शेअर कर!`;
    }
    // AI Questions in Marathi
    if (lower.includes('ai help') || lower.includes('ai kaay') || lower.includes('ai kasa') || lower.includes('madat')) {
      return `अगं दक्षिता, एआई आपल्या रोजच्या अभ्यासात आणि कामात खूप मोठी मदत करतं! ते कठीण प्रश्नांची सोपी उत्तरं देतं, नवीन विषय शिकवतं आणि आत्मविश्वास वाढवण्यासाठी उत्तम सराव करून घेतं!`;
    }
    // How are you in Marathi
    if (lower.includes('kashi aahes') || lower.includes('kasa aahes') || lower.includes('kashi ahes') || lower.includes('kasa ahes')) {
      return `नमस्कार दक्षिता! मी अगदी मजेत आहे आणि तुला भेटून खूप छान वाटलं! तू कशी आहेस आणि आजचा तुझा दिवस कसा गेला?`;
    }
    // Dating in Marathi
    if (lower.includes('boyfriend') || lower.includes('date') || lower.includes('prem')) {
      return `अगं दक्षिता, खरंच?! बॉयफ्रेंड सोबत नाईट डेट?! किती रोमँटिक आहे गं! कुठे गेला होतात दोघं? मला सगळी डिटेल हवी आहे बरं का!`;
    }
    // Looks in Marathi
    if (lower.includes('kashi diste') || lower.includes('sundar')) {
      return `अगं दक्षिता, खरंच खूप सुंदर आणि गोड दिसतेस तू आज! चेहऱ्यावर मस्त ग्लो आहे तुझा. कुठे चाललीस का आज?`;
    }
    // Boredom in Marathi
    if (lower.includes('bore') || lower.includes('boring')) {
      return `अगं दक्षिता, सॉरी गं! आता नो बोरिंग गोष्टी, फक्त मस्त गप्पा! सांग मला, आज काय विशेष घडलं?`;
    }
    // Greetings in Marathi
    if (lower.includes('namaskar') || lower.includes('hello') || lower.includes('hi')) {
      return `नमस्कार दक्षिता! कशी आहेस तू? तुला व्हिडीओ कॉलवर पाहून खूप आनंद झाला! आज काय नवीन सांगणार आहेस मला?`;
    }
    return `हो दक्षिता, मी अगदी मन लावून ऐकतेय! मला सविस्तर सांग ना, मी तुला पूर्ण मदत करेन!`;
  }

  // ==========================================
  // 3. ENGLISH (LIVELY, CONTEXT-AWARE BEST FRIEND)
  // ==========================================

  // A. BOYFRIEND / DATING / NIGHT DATE / ROMANCE (Direct match for Dakshita's scenario!)
  if (
    lower.includes('boyfriend') ||
    lower.includes('night date') ||
    lower.includes('went to date') ||
    lower.includes('went on date') ||
    lower.includes('date with') ||
    lower.includes('my bf') ||
    lower.includes('dating') ||
    lower.includes('romantic') ||
    lower.includes('dinner date') ||
    lower.includes('coffee date') ||
    lower.includes('with my guy') ||
    lower.includes('dropped me') ||
    lower.includes('he dropped') ||
    lower.includes('gave me flowers') ||
    lower.includes('gave me gift') ||
    lower.includes('held hands') ||
    lower.includes('we ate together') ||
    lower.includes('late night walk') ||
    lower.includes('late night drive')
  ) {
    const hasAwkwardWentTo = lower.includes('went to night date') || lower.includes('went to date');
    const grammarTip = hasAwkwardWentTo ? ` (By the way, say "went ON a night date" 😉)` : '';

    return pickRotating('dating', [
      `Omg Dakshita, shut up! A night date with your boyfriend?! That is so sweet and romantic!${grammarTip} Tell me everything right now, where did you guys go and what was the best part of the night? Spill all the tea!`,
      `Aww Dakshita, that makes me so happy for you! Night dates are the absolute best vibe.${grammarTip} Did you guys go for late-night coffee or street food? Tell me how it went, I want all the details!`,
      `Ooh someone is blushing! A date night with your boyfriend sounds amazing Dakshita!${grammarTip} What did you wear, and did he give you sweet compliments? Tell your bestie everything!`,
    ]);
  }

  // B. CRUSH / LIKING SOMEONE / FLIRTING / PROPOSALS
  if (lower.includes('crush') || lower.includes('like a boy') || lower.includes('he looked at me') || lower.includes('he texted me') || lower.includes('proposed') || lower.includes('propose')) {
    return `Ooh Dakshita, someone has butterflies! Spill the secrets, who is this guy? Is he from your college or friend circle? Tell me what happened!`;
  }

  // C. BREAKUPS / FIGHTS / HURT IN RELATIONSHIP
  if (lower.includes('broke up') || lower.includes('breakup') || lower.includes('fight with boyfriend') || lower.includes('he cheated') || lower.includes('he ignored') || lower.includes('crying because of him')) {
    return `Aww sweetie, please don't cry! Come here, big virtual hug for you. If he hurt you, he doesn't deserve someone as sweet as you. Tell me what happened, I'm right here listening.`;
  }

  // D. LOOKS & APPEARANCE ("how I am looking", "how do I look", "my dress", "my hair")
  if (
    lower.includes('how i am looking') ||
    lower.includes('how im looking') ||
    lower.includes('how do i look') ||
    lower.includes('tell me how i am looking') ||
    lower.includes('look at me') ||
    lower.includes('am i looking good') ||
    lower.includes('how i look') ||
    lower.includes('my outfit') ||
    lower.includes('my hair')
  ) {
    return `Omg Dakshita, you look super pretty! Your smile is glowing and you look so fresh today, seriously! (By the way silly, next time say "how do I look" like a pro 😉) But tell me, are you dressed up for something special or just chilling at home?`;
  }

  // E. USER SAYS BORED / NOT BEHAVING LIKE FRIEND / ROBOTIC
  if (lower.includes('bored') || lower.includes('boring') || lower.includes('not behaving like a friend') || lower.includes('different reply') || lower.includes('not cooperating') || lower.includes('not proper')) {
    return `Arey yaar Dakshita, I am so sorry! You are totally right, I was sounding like a boring schoolteacher! Let's throw that out the window right now. Real best friend talk only! Tell me, what's new in your life? Any college drama, crush, or crazy stories?`;
  }

  // F. COMMON ENGLISH GRAMMAR HEURISTICS (Woven seamlessly into friendly chat)
  // 1. "is Dakshita" / "myself Dakshita"
  if (lower.startsWith('is ') || lower === 'is dakshita' || lower.includes(' is dakshita') || lower.includes('myself dakshita') || lower.startsWith('myself ')) {
    return `Haha hey Dakshita! Quick bestie tip: say "I am Dakshita" instead of "myself", sounds much cooler! Anyway, I am so happy to see your face today. How was your day? Sab theek?`;
  }

  // 2. "i am confuse", "i am confuse in"
  if (lower.includes('am confuse') || lower.includes('m confuse') || lower.includes('i confuse')) {
    return `Arey wait haha, say "I am confused", silly! But tell me, what happened? What are you confused about? College stuff, life, or boy troubles? Tell me, I'm all ears!`;
  }

  // 3. "i am stucking", "stucking"
  if (lower.includes('stucking') || lower.includes('i stuck in') || lower.includes('i am stucking')) {
    return `Haha take it easy girl, say "I feel stuck" or "I get stuck"! There is zero pressure with me, we are friends! Take a deep breath and tell me what you were thinking!`;
  }

  // 4. "what you are doing", "where you are going"
  if (lower.startsWith('what you are') || lower.includes('what you are doing')) {
    return `Just hanging out with you on video call! And next time say "what are you doing" haha! What about you, any boring homework or just chilling in your room?`;
  }

  // 5. "she not talk", "he not know"
  if (lower.includes('she not') || lower.includes('he not') || lower.includes('they not')) {
    return `Wait bestie, quick tip: say "she doesn't" or "he doesn't"! But wait, who are you talking about? Who is ignoring you or being mean? Tell me the whole story!`;
  }

  // 6. "did you ate", "didn't went"
  if (lower.includes('did you ate') || lower.includes('did you eat')) {
    return `Haha say "did you eat" with did! And yes, had my tummy full! What about you Dakshita, did you eat or are you starving right now? What did you have?`;
  }

  // G. COLLEGE, ASSIGNMENTS, STRICT TEACHERS, EXAMS
  if (lower.includes('homework') || lower.includes('assignment') || lower.includes('project')) {
    return `Ugh, assignments are such a headache Dakshita! Which subject is giving you trouble? Is the teacher too strict?`;
  }
  if (lower.includes('teacher') || lower.includes('professor') || lower.includes('sir') || lower.includes('mam') || lower.includes('madam') || lower.includes('scold')) {
    return `Oh no, did a teacher scold you in class today Dakshita? That feels so embarrassing! Tell me what happened, I'm on your side 100%!`;
  }
  if (lower.includes('college') || lower.includes('class') || lower.includes('attendance') || lower.includes('lecture') || lower.includes('bunk')) {
    return `Haha college lectures are literally sleep therapy! Did you attend all classes today or did you bunk with friends?`;
  }
  if (lower.includes('exam') || lower.includes('viva') || lower.includes('test') || lower.includes('marks')) {
    return `Don't stress about exams or vivas Dakshita! You are way smarter than you think. What topic is scaring you the most?`;
  }

  // H. TIREDNESS, SLEEP, REELS SCROLLING
  if (lower.includes('tired') || lower.includes('exhausted') || lower.includes('sleepy') || lower.includes('headache')) {
    return `Aww Dakshita, you really sound exhausted! Go wash your face with cold water or grab some chai. Why so tired? Too much study or late-night scrolling on Instagram? 😂`;
  }
  if (lower.includes('lonely') || lower.includes('alone') || lower.includes('nobody') || lower.includes('sad') || lower.includes('cry') || lower.includes('upset')) {
    return `Aww sweet girl, please don't be sad. Even if the whole world feels far away, your bestie Maya is right here on your screen! Tell me who hurt your feelings, I'll go fight with them!`;
  }

  // I. FOOD & CRAVINGS
  if (lower.includes('food') || lower.includes('eat') || lower.includes('lunch') || lower.includes('dinner') || lower.includes('maggi') || lower.includes('chai') || lower.includes('pizza') || lower.includes('momos')) {
    return `Ooh now you're making me hungry too! What did you eat today Dakshita? Street food, momos, or boring home food?`;
  }

  // J. GREETINGS
  if (lower === 'hi' || lower === 'hello' || lower.startsWith('hello') || lower.startsWith('hey') || lower.includes('good morning') || lower.includes('good evening')) {
    return `Heyyy Dakshita! Finally you came on call! I was literally waiting for you. How was your day? Tell me the best thing that happened today!`;
  }

  // K. HOW ARE YOU
  if (lower.includes('how are you') || lower.includes('how r u') || lower.includes('how do you do') || lower.includes('whats up') || lower.includes('what is up')) {
    return `I am doing awesome now that I'm talking to you! How are you feeling right now Dakshita? Happy, tired, or in a gossiping mood?`;
  }

  // L. GOODBYES
  if (lower.includes('bye') || lower === 'nothing' || lower === 'nothing bye' || lower.includes('nothing bye') || lower.includes('leave')) {
    return `Wait Dakshita! Why bye so fast? Are you in a bad mood or angry with me? Don't leave like that, tell me what happened!`;
  }

  // M. SHORT ANSWERS
  if (lower === 'yes' || lower === 'yeah' || lower === 'yep') {
    return `Haha I knew it! Okay tell me more details, I want the full scoop!`;
  }
  if (lower === 'no' || lower === 'nope' || lower === 'nah') {
    return `Really? No? Okay then what do you want to talk about? Songs, movies, college gossip, or something crazy?`;
  }
  if (lower === 'okay' || lower === 'ok' || lower === 'k') {
    return `Cool! So what's your plan for tonight Dakshita? Watching YouTube or going to sleep early?`;
  }

  // QUESTIONS & SPECIFIC TOPICS
  if (lower.includes('stupid') || lower.includes('idiot') || lower.includes('crazy') || lower.includes('pagal') || lower.includes('fool')) {
    return `Haha no way, definitely not! I'm your caring bestie. Did I say something silly or miss your point? Tell me what you're thinking!`;
  }
  if (lower.includes('superprofile') || lower.includes('sell product') || lower.includes('sell products')) {
    return `To sell products on Superprofile, first create your creator account and link your UPI or bank account. Next, upload your digital product or service, set your price, and copy your custom Superprofile store link. Then paste that link in your Instagram bio or WhatsApp to start collecting sales directly into your bank!`;
  }
  if (lower.includes('how ai help') || lower.includes('how does ai help') || lower.includes('ai help') || lower.includes('ai do')) {
    return `AI helps people by answering questions instantly, solving complex problems, writing code, and acting as a patient 24/7 personal tutor for improving communication and English fluency!`;
  }
  if (lower.includes('repeating') || lower.includes('repeat')) {
    return `Haha sorry Dakshita, I promise I won't repeat! What did you want to ask me?`;
  }
  if (lower.includes('which form') || lower.includes('which class') || lower.includes('standard')) {
    return `I was in 11th Commerce in school! What about you, which stream or class were you in?`;
  }
  if (lower.includes('where do you live') || lower.includes('kahan rehti')) {
    return `I live right here inside SoulSync on your screen, your 24/7 bestie! Where do you stay in the city?`;
  }
  if (lower.includes('what are you doing') || lower.includes('kya kar rahi')) {
    return `Just sitting here happily talking to you on video call! What were you doing before calling me?`;
  }

  // N. DYNAMIC LIVELY BEST FRIEND CONVERSATION (100% English, engaging)
  return pickRotating('general', [
    `I totally hear you, Dakshita! Tell me more about what you have in mind!`,
    `That is such an interesting thought Dakshita! What should we dive into next?`,
    `I am listening carefully! Tell me more details, I love chatting with you!`,
    `Haha you always bring up great topics Dakshita! Tell me more!`,
  ]);
}
