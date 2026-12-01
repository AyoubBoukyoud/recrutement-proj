#!/usr/bin/env python3
"""Measure stored predictions against independently rated, consented samples.

Input: JSONL {sample_id, level, skill, human_pass, predicted_pass}.
This never submits learner text to a provider or adjusts grading thresholds.
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path

LEVELS = ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
SKILLS = ('reading', 'listening', 'writing', 'speaking')


def evaluate(records):
    groups = defaultdict(lambda: dict(samples=0, true_pass=0, true_fail=0, false_pass=0, false_fail=0))
    seen = set()
    for row in records:
        identity = (row.get('sample_id'), row.get('level'), row.get('skill'))
        if not isinstance(identity[0], str) or not identity[0].strip() or identity[1] not in LEVELS or identity[2] not in SKILLS:
            raise ValueError('Every sample needs an id, level A1–C2 and a supported skill.')
        if identity in seen:
            raise ValueError(f'Duplicate sample: {identity}')
        seen.add(identity)
        human, predicted = row.get('human_pass'), row.get('predicted_pass')
        if type(human) is not bool or type(predicted) is not bool:
            raise ValueError('human_pass and predicted_pass must be JSON booleans from complete ratings.')
        bucket = groups[(identity[1], identity[2])]
        bucket['samples'] += 1
        key = ('true_pass' if predicted else 'false_fail') if human else ('false_pass' if predicted else 'true_fail')
        bucket[key] += 1
    if not seen:
        raise ValueError('The evaluation set is empty.')
    results = []
    for (level, skill), counts in sorted(groups.items(), key=lambda item: (LEVELS.index(item[0][0]), item[0][1])):
        negatives = counts['false_pass'] + counts['true_fail']
        positives = counts['true_pass'] + counts['false_fail']
        results.append(dict(level=level, skill=skill, **counts,
                            agreement=(counts['true_pass'] + counts['true_fail']) / counts['samples'],
                            false_pass_rate=counts['false_pass'] / negatives if negatives else None,
                            false_fail_rate=counts['false_fail'] / positives if positives else None))
    covered = set(groups)
    return dict(samples=len(seen), results=results,
                missing=[dict(level=level, skill=skill) for level in LEVELS for skill in SKILLS if (level, skill) not in covered],
                note='Observed agreement only. Independent ratings, representative held-out samples and subgroup/repeatability studies are still required.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dataset', type=Path)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    try:
        result = evaluate(json.loads(line) for line in args.dataset.read_text().splitlines() if line.strip())
    except (ValueError, OSError) as error:
        parser.error(str(error))
    rendered = json.dumps(result, indent=2) + '\n'
    if args.output:
        args.output.write_text(rendered)
    else:
        print(rendered, end='')


if __name__ == '__main__':
    main()
