import os
import json
import pandas as pd
from datasets import Dataset
from transformers import AutoTokenizer, AutoModelForSequenceClassification, TrainingArguments, Trainer
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score

LABELS = ['Low', 'Medium', 'High', 'Critical']
LABEL_MAP = {label: i for i, label in enumerate(LABELS)}

def compute_metrics(pred):
    labels = pred.label_ids
    preds = pred.predictions.argmax(-1)
    acc = accuracy_score(labels, preds)
    f1 = f1_score(labels, preds, average='macro', zero_division=0)
    precision = precision_score(labels, preds, average='macro', zero_division=0)
    recall = recall_score(labels, preds, average='macro', zero_division=0)
    return {
        'accuracy': acc,
        'f1_macro': f1,
        'precision_macro': precision,
        'recall_macro': recall
    }

def train_model():
    dir_name = os.path.dirname(__file__)
    data_path = os.path.join(dir_name, 'threat_data.csv')
    json_path = os.path.join(dir_name, 'threat_data.json')
    
    if os.path.exists(json_path):
        with open(json_path, 'r') as f:
            data = json.load(f)
        df = pd.DataFrame(data)
    elif os.path.exists(data_path):
        df = pd.read_csv(data_path)
        if 'report_text' in df.columns and 'threat_level' in df.columns:
            df = df.rename(columns={'report_text': 'text', 'threat_level': 'label'})
    else:
        from models.threat_analyzer.generate_data import generate_threat_data
        generate_threat_data()
        df = pd.read_csv(data_path)
        df = df.rename(columns={'report_text': 'text', 'threat_level': 'label'})

    df['label'] = df['label'].map(LABEL_MAP)
    df = df.dropna(subset=['text', 'label'])
    df['label'] = df['label'].astype(int)

    dataset = Dataset.from_pandas(df)
    dataset = dataset.train_test_split(test_size=0.2, seed=42, stratify_by_column="label")
    
    model_name = 'distilbert-base-uncased'
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    
    def tokenize_function(examples):
        return tokenizer(examples['text'], padding='max_length', truncation=True, max_length=128)
        
    tokenized_datasets = dataset.map(tokenize_function, batched=True)
    
    model = AutoModelForSequenceClassification.from_pretrained(
        model_name, 
        num_labels=4,
        id2label={i: l for i, l in enumerate(LABELS)},
        label2id=LABEL_MAP
    )
    
    saved_model_dir = os.path.join(dir_name, 'saved_model')
    
    training_args = TrainingArguments(
        output_dir=saved_model_dir,
        num_train_epochs=3,
        per_device_train_batch_size=8,
        per_device_eval_batch_size=8,
        evaluation_strategy="epoch",
        save_strategy="epoch",
        logging_dir=os.path.join(dir_name, 'logs'),
        load_best_model_at_end=True,
    )
    
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=tokenized_datasets['train'],
        eval_dataset=tokenized_datasets['test'],
        compute_metrics=compute_metrics,
    )
    
    print("Starting fine-tuning of DistilBERT...")
    trainer.train()
    
    print("Saving the best model to saved_model/")
    trainer.save_model(saved_model_dir)
    tokenizer.save_pretrained(saved_model_dir)
    
    eval_results = trainer.evaluate()
    with open(os.path.join(dir_name, 'threat_metrics.json'), 'w') as f:
        json.dump(eval_results, f, indent=4)
        
    print("Training complete and model saved.")

if __name__ == '__main__':
    train_model()
