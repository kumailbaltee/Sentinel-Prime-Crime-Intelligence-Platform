import os
import torch
import torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForSequenceClassification

_model = None
_tokenizer = None
_device = None

LABELS = ['Low', 'Medium', 'High', 'Critical']

def load_classifier():
    global _model, _tokenizer, _device
    if _model is None or _tokenizer is None:
        _device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        dir_name = os.path.dirname(__file__)
        saved_model_path = os.path.join(dir_name, 'saved_model')
        
        # Load fine-tuned model if exists, otherwise base model
        if os.path.exists(saved_model_path):
            model_name_or_path = saved_model_path
        else:
            model_name_or_path = 'distilbert-base-uncased'
            
        _tokenizer = AutoTokenizer.from_pretrained(model_name_or_path)
        _model = AutoModelForSequenceClassification.from_pretrained(
            model_name_or_path, 
            num_labels=4,
            id2label={i: label for i, label in enumerate(LABELS)},
            label2id={label: i for i, label in enumerate(LABELS)}
        )
        _model.to(_device)
        _model.eval()

def classify_threat(text):
    load_classifier()
    
    inputs = _tokenizer(text, return_tensors="pt", truncation=True, max_length=512, padding=True).to(_device)
    
    with torch.no_grad():
        outputs = _model(**inputs)
        logits = outputs.logits
        probabilities = F.softmax(logits, dim=1).squeeze().tolist()
        
    if not isinstance(probabilities, list):
        probabilities = [probabilities]
        
    pred_idx = probabilities.index(max(probabilities))
    pred_class = LABELS[pred_idx]
    confidence = round(float(probabilities[pred_idx]), 4)
    
    prob_dict = {label: round(float(prob), 4) for label, prob in zip(LABELS, probabilities)}
    
    return {
        'threat_level': pred_class,
        'confidence': confidence,
        'all_scores': prob_dict,
        'probabilities': prob_dict
    }