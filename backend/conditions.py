"""Condition packs: drills, shown measures, feedback rules and default phrases per condition.

This is a practice aid. Nothing here diagnoses. Every pack is a draft for a speech
therapist to review. A language without a written pack for a condition falls back
to the general everyday phrases.
"""
import json
from pathlib import Path
from .scoring import classify

ROOT = Path(__file__).resolve().parent.parent
DEFAULT = 'parkinsons'

CONDITIONS = {
    'parkinsons': {
        'name': "Parkinson's", 'focus': 'Loudness and clarity',
        'summary': 'A loud, steady "aaah", then everyday sentences read clearly.',
        'drills': ['baseline', 'loudness', 'sentence'],
        'metrics': ['loudness', 'intelligibility', 'pace', 'pauses'],
        'rule': 'Green: 80% of words clear and loudness at target. Amber: 50-79%, or within 3 dB of target.',
    },
    'stuttering': {
        'name': 'Stuttering', 'focus': 'Pace and fluency',
        'summary': 'Slow, paced reading with a guide that moves one word at a time.',
        'drills': ['paced', 'sentence'],
        'metrics': ['pace', 'pauses', 'intelligibility'],
        'pace': [70, 130],
        'rule': 'Green: 80% of words clear and pace inside 70-130 wpm. Amber: 50% clear, or pace within 20 wpm of that range.',
    },
    'apraxia': {
        'name': 'Childhood apraxia', 'focus': 'Sound sequences and word shaping',
        'summary': 'Short syllable chains that grow one sound at a time, heard first and then repeated.',
        'drills': ['syllable', 'sentence'],
        'metrics': ['intelligibility', 'pace'],
        'rule': 'Green: 80% of sounds in order. Amber: 50-79%.',
    },
    'aphasia': {
        'name': 'Aphasia', 'focus': 'Word finding',
        'summary': 'Naming everyday things from a spoken clue, with the first sound as a hint.',
        'drills': ['naming', 'sentence'],
        'metrics': ['intelligibility'],
        'rule': 'Green: 70% of the word or phrase found. Amber: 40-69%.',
    },
}

def _p(text, roman='', **extra):
    return {'text': text, 'roman': roman, **extra}

PACKS = {
    'stuttering': {
        'hi-IN': [_p('सुबह की चाय बहुत अच्छी लगती है।', 'Subah ki chai bahut acchi lagti hai.'),
                  _p('कृपया मुझे बस स्टॉप का रास्ता बताइए।', 'Kripya mujhe bus stop ka raasta bataiye.'),
                  _p('आज मौसम बहुत अच्छा है।', 'Aaj mausam bahut accha hai.'),
                  _p('मुझे एक ग्लास पानी चाहिए।', 'Mujhe ek glass paani chahiye.'),
                  _p('धीरे बोलना भी ठीक है।', 'Dheere bolna bhi theek hai.')],
        'en-IN': [_p('Morning tea always tastes good.'), _p('Please tell me the way to the bus stop.'),
                  _p('The weather is lovely today.'), _p('I would like a glass of water.'),
                  _p('Speaking slowly is perfectly fine.')],
        'bn-IN': [_p('সকালের চা খুব ভালো লাগে।', 'Sokaler cha khub bhalo lage.'),
                  _p('দয়া করে বাস স্টপের রাস্তা বলুন।', 'Doya kore bas stoper rasta bolun.'),
                  _p('আজ আবহাওয়া খুব সুন্দর।', 'Aj abohawa khub sundor.'),
                  _p('আমার এক গ্লাস জল দরকার।', 'Amar ek glass jol dorkar.'),
                  _p('ধীরে বলাও ঠিক আছে।', 'Dhire bolao thik achhe.')],
        'mr-IN': [_p('सकाळची चहा खूप छान लागते.', 'Sakalchi chaha khup chhan lagate.'),
                  _p('कृपया मला बस स्टॉपचा रस्ता सांगा.', 'Kripya mala bus stopcha rasta sanga.'),
                  _p('आज हवामान खूप छान आहे.', 'Aj havaman khup chhan aahe.'),
                  _p('मला एक ग्लास पाणी हवे.', 'Mala ek glass paani have.'),
                  _p('हळू बोलणे ठीक आहे.', 'Halu bolne thik aahe.')],
        'te-IN': [_p('ఉదయపు టీ చాలా బాగుంటుంది.', 'Udayapu tea chala baguntundi.'),
                  _p('దయచేసి బస్ స్టాప్ దారి చెప్పండి.', 'Dayachesi bus stop dari cheppandi.'),
                  _p('ఈ రోజు వాతావరణం చాలా బాగుంది.', 'Ee roju vatavaranam chala bagundi.'),
                  _p('నాకు ఒక గ్లాస్ నీళ్ళు కావాలి.', 'Naku oka glass neellu kavali.'),
                  _p('నెమ్మదిగా మాట్లాడడం కూడా మంచిదే.', 'Nemmadiga matladadam kuda manchide.')],
    },
    'apraxia': {
        'hi-IN': [_p('पा', 'pa'), _p('पा टा', 'pa ta'), _p('पा टा का', 'pa ta ka'), _p('मामा', 'mama'), _p('पानी', 'paani')],
        'mr-IN': [_p('पा', 'pa'), _p('पा टा', 'pa ta'), _p('पा टा का', 'pa ta ka'), _p('मामा', 'mama'), _p('पाणी', 'paani')],
        'bn-IN': [_p('পা', 'pa'), _p('পা টা', 'pa ta'), _p('পা টা কা', 'pa ta ka'), _p('মামা', 'mama'), _p('বাবা', 'baba')],
        'te-IN': [_p('పా', 'pa'), _p('పా టా', 'pa ta'), _p('పా టా కా', 'pa ta ka'), _p('మామ', 'mama'), _p('పాప', 'paapa')],
        'en-IN': [_p('pa'), _p('pa ta'), _p('pa ta ka'), _p('mama'), _p('baby')],
    },
    'aphasia': {
        'hi-IN': [_p('चाय', 'chai', cue='सुबह पीते हैं, गरम और मीठी।', hint='चा…'),
                  _p('पानी', 'paani', cue='प्यास लगने पर पीते हैं।', hint='पा…'),
                  _p('फोन', 'phone', cue='इससे बात करते हैं।', hint='फो…'),
                  _p('डॉक्टर', 'doctor', cue='बीमार होने पर इनसे मिलते हैं।', hint='डॉ…'),
                  _p('मुझे चाय चाहिए।', 'Mujhe chai chahiye.', cue='चाय माँगिए।', hint='मुझे…')],
        'en-IN': [_p('tea', cue='A warm drink in the morning.', hint='t…'),
                  _p('water', cue='You drink it when you are thirsty.', hint='wa…'),
                  _p('phone', cue='You use it to call someone.', hint='ph…'),
                  _p('doctor', cue='You see them when you are unwell.', hint='do…'),
                  _p('I would like some tea.', cue='Ask for a cup of tea.', hint='I would…')],
        'bn-IN': [_p('চা', 'cha', cue='সকালে খান, গরম আর মিষ্টি।', hint='চা…'),
                  _p('জল', 'jol', cue='তেষ্টা পেলে খান।', hint='জ…'),
                  _p('ফোন', 'phone', cue='এটা দিয়ে কথা বলেন।', hint='ফো…'),
                  _p('ডাক্তার', 'daktar', cue='অসুস্থ হলে এঁদের কাছে যান।', hint='ডা…'),
                  _p('আমার চা চাই।', 'Amar cha chai.', cue='চা চান।', hint='আমার…')],
        'mr-IN': [_p('चहा', 'chaha', cue='सकाळी पितात, गरम आणि गोड.', hint='च…'),
                  _p('पाणी', 'paani', cue='तहान लागल्यावर पितात.', hint='पा…'),
                  _p('फोन', 'phone', cue='याने बोलतात.', hint='फो…'),
                  _p('डॉक्टर', 'doctor', cue='आजारी असताना भेटतात.', hint='डॉ…'),
                  _p('मला चहा हवा.', 'Mala chaha hava.', cue='चहा मागा.', hint='मला…')],
        'te-IN': [_p('టీ', 'tea', cue='ఉదయం తాగుతారు, వేడిగా తీపిగా.', hint='టీ…'),
                  _p('నీళ్ళు', 'neellu', cue='దాహం వేస్తే తాగుతారు.', hint='నీ…'),
                  _p('ఫోన్', 'phone', cue='దీనితో మాట్లాడతారు.', hint='ఫో…'),
                  _p('డాక్టర్', 'doctor', cue='అనారోగ్యంగా ఉంటే వీళ్ళ దగ్గరకు వెళ్తారు.', hint='డా…'),
                  _p('నాకు టీ కావాలి.', 'Naku tea kavali.', cue='టీ అడగండి.', hint='నాకు…')],
    },
}

FEEDBACK = {
    'stuttering': {
        'hi-IN': {'green': 'बहुत अच्छा, आराम से और साफ़।', 'amber': 'थोड़ा और धीरे, हर शब्द को समय दें।', 'red': 'कोई जल्दी नहीं। साँस लें और फिर धीरे से बोलें।'},
        'en-IN': {'green': 'Lovely, calm and clear.', 'amber': 'A little slower, give each word its time.', 'red': 'No rush. Take a breath and try again slowly.'},
        'bn-IN': {'green': 'খুব ভালো, ধীরে ও স্পষ্ট।', 'amber': 'আরেকটু ধীরে, প্রতিটি শব্দকে সময় দিন।', 'red': 'তাড়াহুড়ো নেই। শ্বাস নিন, আবার ধীরে বলুন।'},
        'mr-IN': {'green': 'छान, शांतपणे आणि स्पष्ट.', 'amber': 'थोडे हळू, प्रत्येक शब्दाला वेळ द्या.', 'red': 'घाई नाही. श्वास घ्या आणि हळू बोला.'},
        'te-IN': {'green': 'బాగుంది, ప్రశాంతంగా స్పష్టంగా.', 'amber': 'కొంచెం నెమ్మదిగా, ప్రతి పదానికి సమయం ఇవ్వండి.', 'red': 'తొందర లేదు. శ్వాస తీసుకోండి, మళ్ళీ నెమ్మదిగా చెప్పండి.'},
    },
    'apraxia': {
        'hi-IN': {'green': 'शाबाश! आवाज़ें सही क्रम में थीं।', 'amber': 'अच्छा प्रयास। एक बार फिर, धीरे-धीरे।', 'red': 'चलिए साथ में सुनते हैं, फिर दोबारा बोलते हैं।'},
        'en-IN': {'green': 'Well done, the sounds came in order.', 'amber': 'Good try. Once more, slowly.', 'red': "Let's listen together, then say it again."},
        'bn-IN': {'green': 'সাবাশ! শব্দগুলো সঠিক ক্রমে ছিল।', 'amber': 'ভালো চেষ্টা। আরেকবার, ধীরে ধীরে।', 'red': 'চলো একসাথে শুনি, তারপর আবার বলি।'},
        'mr-IN': {'green': 'शाब्बास! आवाज बरोबर क्रमात आले.', 'amber': 'चांगला प्रयत्न. पुन्हा एकदा, हळूहळू.', 'red': 'चला एकत्र ऐकू, मग पुन्हा बोलू.'},
        'te-IN': {'green': 'భలే! శబ్దాలు సరైన క్రమంలో వచ్చాయి.', 'amber': 'మంచి ప్రయత్నం. మరోసారి, నెమ్మదిగా.', 'red': 'కలిసి విందాం, తర్వాత మళ్ళీ చెప్పుదాం.'},
    },
    'aphasia': {
        'hi-IN': {'green': 'बहुत बढ़िया, सही शब्द मिला!', 'amber': 'बहुत पास! पहला अक्षर सुनें और फिर बोलें।', 'red': 'कोई बात नहीं। सुनिए, फिर साथ में बोलते हैं।'},
        'en-IN': {'green': 'Well done, you found the word.', 'amber': 'Very close. Hear the first sound and try again.', 'red': "That's okay. Listen, then we'll say it together."},
        'bn-IN': {'green': 'দারুণ, সঠিক শব্দ পেয়েছেন!', 'amber': 'খুব কাছে! প্রথম অক্ষর শুনুন, আবার বলুন।', 'red': 'কিছু হয়নি। শুনুন, তারপর একসাথে বলি।'},
        'mr-IN': {'green': 'छान, बरोबर शब्द सापडला!', 'amber': 'खूप जवळ! पहिले अक्षर ऐका आणि पुन्हा बोला.', 'red': 'काही हरकत नाही. ऐका, मग एकत्र बोलू.'},
        'te-IN': {'green': 'బాగుంది, సరైన పదం దొరికింది!', 'amber': 'చాలా దగ్గర! మొదటి అక్షరం వినండి, మళ్ళీ చెప్పండి.', 'red': 'పర్వాలేదు. వినండి, తర్వాత కలిసి చెప్దాం.'},
    },
}

SCENARIOS = {
    'en-IN': [
        _p('I would like a glass of water, please.', '', cue='Family call: What would you like to drink?'),
        _p('Hello, may I speak to the doctor?', '', cue='Doctor visit: Someone answers the phone. What do you say?'),
        _p('I am feeling better today, thank you.', '', cue='Doctor visit: The doctor asks how you are feeling today.'),
        _p('Please give me my blood pressure tablets.', '', cue='Pharmacy: The pharmacist asks which medicine you need.'),
        _p('Please take me to the city hospital.', '', cue='Auto-rickshaw: The driver asks where you want to go.'),
        _p('I want to check my account balance, please.', '', cue='Bank: The clerk asks how they can help you today.'),
    ],
    # Draft Hindi/Bengali/Marathi/Telugu scenario additions below need native-speaker review.
    'hi-IN': [
        _p('मुझे एक ग्लास पानी चाहिए।', 'Mujhe ek glass paani chahiye.', cue='आपको पीने के लिए क्या चाहिए?'),
        _p('नमस्ते, क्या मैं डॉक्टर से बात कर सकता हूँ?', 'Namaste, kya main doctor se baat kar sakta hoon?', cue='फ़ोन उठने पर आप क्या कहेंगे?'),
        _p('आज मुझे पहले से बेहतर लग रहा है।', 'Aaj mujhe pehle se behtar lag raha hai.', cue='डॉक्टर पूछते हैं, आज आपकी तबीयत कैसी है?'),
        _p('कृपया मुझे मेरी दवाई दे दीजिए।', 'Kripya mujhe meri dawai de dijiye.', cue='दवाई की दुकान: आपको कौन-सी दवाई चाहिए?'),
        _p('कृपया मुझे मुख्य अस्पताल ले चलिए।', 'Kripya mujhe mukhya aspatal le chaliye.', cue='ऑटो-रिक्शा: आपको कहाँ जाना है?'),
        _p('मुझे अपने खाते की जानकारी देखनी है।', 'Mujhe apne khaate ki jaankari dekhni hai.', cue='बैंक: आज मैं आपकी क्या मदद कर सकता हूँ?'),
    ],
    'bn-IN': [
        _p('আমার এক গ্লাস জল চাই।', 'Amar ek glass jol chai.', cue='আপনি কী পান করতে চান?'),
        _p('নমস্কার, আমি কি ডাক্তারের সাথে কথা বলতে পারি?', 'Nomoshkar, ami ki daktarer sathe kotha bolte pari?', cue='ফোন ধরলে আপনি কী বলবেন?'),
        _p('আজ আমি আগের থেকে ভালো আছি।', 'Aj ami ager theke bhalo achhi.', cue='ডাক্তার জিজ্ঞাসা করছেন, আজ কেমন আছেন?'),
        _p('দয়া করে আমাকে আমার ওষুধটা দিন।', 'Doya kore amake amar oshudhta din.', cue='ফার্মেসি: আপনার কোন ওষুধ লাগবে?'),
        _p('দয়া করে আমাকে বড় হাসপাতালে নিয়ে চলুন।', 'Doya kore amake boro haspatale niye cholun.', cue='অটো-রিকশা: আপনি কোথায় যাবেন?'),
        _p('আমি আমার অ্যাকাউন্টের ব্যালেন্স জানতে চাই।', 'Ami amar account-er balance jante chai.', cue='ব্যাংক: আজ আপনাকে কীভাবে সাহায্য করতে পারি?'),
    ],
    'mr-IN': [
        _p('मला एक ग्लास पाणी हवे आहे.', 'Mala ek glass paani have aahe.', cue='तुम्हाला पिण्यासाठी काय हवे आहे?'),
        _p('नमस्कार, मी डॉक्टरांशी बोलू शकतो का?', 'Namaskar, mi doctoranshi bolu shakto ka?', cue='फोन उचलल्यावर तुम्ही काय म्हणाल?'),
        _p('आज मला बरे वाटत आहे.', 'Aj mala bare vatat aahe.', cue='डॉक्टर विचारतात, आज तुमची तब्येत कशी आहे?'),
        _p('कृपया मला माझी गोळी द्या.', 'Kripya mala majhi goli dya.', cue='औषधाचे दुकान: तुम्हाला कोणते औषध हवे आहे?'),
        _p('कृपया मला मोठ्या रुग्णालयात न्या.', 'Kripya mala mothya rugnalayat nya.', cue='रिक्षा: तुम्हाला कुठे जायचे आहे?'),
        _p('मला माझ्या खात्याची शिल्लक तपासायची आहे.', 'Mala majhya khatyachi shillak tapasaychi aahe.', cue='बँक: आज मी तुम्हाला कशी मदत करू शकतो?'),
    ],
    'te-IN': [
        _p('నాకు ఒక గ్లాస్ నీళ్ళు కావాలి.', 'Naku oka glass neellu kavali.', cue='మీకు తాగడానికి ఏమి కావాలి?'),
        _p('నమస్తే, నేను డాక్టర్‌తో మాట్లాడవచ్చా?', 'Namaste, nenu doctor-tho matladavachha?', cue='ఫోన్ ఎత్తినప్పుడు మీరు ఏమి చెప్తారు?'),
        _p('ఈ రోజు నాకు కొంచెం బాగుంది.', 'Ee roju naku konchem bagundi.', cue='డాక్టర్ అడుగుతున్నారు, ఈ రోజు మీ ఆరోగ్యం ఎలా ఉంది?'),
        _p('దయచేసి నా మందులు ఇవ్వండి.', 'Dayachesi na mandulu ivvandi.', cue='మందుల షాప్: మీకు ఏ మందు కావాలి?'),
        _p('దయచేసి నన్ను ఆసుపత్రికి తీసుకెళ్ళండి.', 'Dayachesi nannu asupatriki teesukellandi.', cue='ఆటో: మీరు ఎక్కడికి వెళ్ళాలి?'),
        _p('నా ఖాతా నిల్వ తెలుసుకోవాలి.', 'Na khata nilva telusukovali.', cue='బ్యాంకు: మీకు ఎలా సహాయం చేయగలను?'),
    ],
}


def scenarios(lang):
    return SCENARIOS.get(lang, SCENARIOS['en-IN'])


def valid(condition):
    return condition in CONDITIONS

def _locale(lang):
    return json.loads((ROOT / 'frontend/src/locales.json').read_text(encoding='utf-8'))[lang]

def pack(lang, condition=DEFAULT):
    """Default phrase pack. Parkinson's keeps the original locale pack unchanged."""
    if condition != DEFAULT and lang in PACKS.get(condition, {}):
        return PACKS[condition][lang]
    return _locale(lang)['phrases']

def feedback(lang, condition=DEFAULT):
    own = FEEDBACK.get(condition, {}).get(lang)
    if own:
        return own
    loc = _locale(lang)
    return {k: loc[k] for k in ('green', 'amber', 'red')}

def public():
    return [{'id': cid, **c, 'packs': None if cid == DEFAULT else sorted(PACKS.get(cid, {}))}
            for cid, c in CONDITIONS.items()]

def classify_for(condition, recognition, delta, target, pace=None, pace_range=None, green_cutoff=None, amber_cutoff=None):
    """Feedback colour per condition. Low scores mean 'unclear', never 'wrong'."""
    if condition == 'stuttering':
        if recognition is None or pace is None:
            return 'review'
        lo, hi = pace_range if pace_range else CONDITIONS['stuttering']['pace']
        g = 80 if green_cutoff is None else green_cutoff
        a = 50 if amber_cutoff is None else amber_cutoff
        if recognition >= g and lo <= pace <= hi:
            return 'green'
        if (recognition >= a and lo - 20 <= pace <= hi + 20) or recognition >= g:
            return 'amber'
        return 'red'
    if condition in ('apraxia', 'aphasia'):
        if recognition is None:
            return 'review'
        default_g, default_a = (80, 50) if condition == 'apraxia' else (70, 40)
        g = default_g if green_cutoff is None else green_cutoff
        a = default_a if amber_cutoff is None else amber_cutoff
        return 'green' if recognition >= g else 'amber' if recognition >= a else 'red'
    g = 80 if green_cutoff is None else green_cutoff
    a = 50 if amber_cutoff is None else amber_cutoff
    return classify(recognition, delta, target, green_cutoff=g, amber_cutoff=a)
