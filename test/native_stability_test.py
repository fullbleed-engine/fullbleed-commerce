"""Source-only checks. No native failure or debugger is required."""
import hashlib
import importlib.util
from pathlib import Path
import signal
import tempfile
import unittest
from unittest.mock import patch


path = Path(__file__).resolve().parents[1] / 'tools/check-native-stability.py'
spec = importlib.util.spec_from_file_location('stability', path)
stability = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stability)


class DirectExitTest(unittest.TestCase):
    def test_only_direct_posix_signal_has_a_name(self):
        def identify(code, debugger=None, timed_out=False):
            return stability.direct_signal(code, debugger=debugger, timed_out=timed_out)

        with patch.object(stability, 'os') as system:
            system.name = 'posix'
            self.assertEqual(identify(-signal.SIGSEGV), 'SIGSEGV')
            for code in (0, 1, 139, -9999):
                self.assertIsNone(identify(code))
            self.assertIsNone(identify(-signal.SIGSEGV, debugger='gdb'))
            self.assertIsNone(identify(-signal.SIGSEGV, timed_out=True))
            system.name = 'nt'
            self.assertIsNone(identify(-signal.SIGSEGV))


class PreviewEvidenceTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.events = []
        for i in range(12):
            pdf = self.folder / f'order-{i}-32.pdf'
            pdf.touch()
            # The harness checks the signature and exact bytes, not PNG decoding.
            data = b'\x89PNG\r\n\x1a\n' + bytes([i])
            self.preview = self.folder / f'{pdf.stem}-last.png'
            self.preview.write_bytes(data)
            self.events.append(dict(phase='retained', file=pdf.name,
                                    previewSha256=hashlib.sha256(data).hexdigest()))

    def check(self):
        return stability.preview_evidence(self.folder, self.events)

    def test_every_requested_preview_matches_its_record(self):
        hashes, problems = self.check()
        self.assertEqual(problems, [])
        self.assertEqual(len(hashes), 12)
        self.assertEqual(hashes[self.preview.name], self.events[-1]['previewSha256'])

    def test_detects_substitution_and_missing_file_in_first_run(self):
        self.preview.write_bytes((self.folder / 'order-0-32-last.png').read_bytes())
        self.assertIn('mismatched preview digest', self.check()[1][0])
        self.preview.rename(self.folder / 'other.png')
        self.assertCountEqual(self.check()[1], ['Missing preview ' + self.preview.name,
                                                 'Unexpected preview other.png'])

    def test_rejects_invalid_signature_even_when_hash_matches(self):
        self.preview.write_bytes(b'')
        self.events[-1]['previewSha256'] = hashlib.sha256(b'').hexdigest()
        self.assertIn('Missing PNG signature', self.check()[1][0])

    def test_detects_missing_or_duplicate_retained_event(self):
        last = self.events.pop()
        self.assertTrue(self.check()[1])
        self.events.extend([last, last])
        self.assertIn('Duplicate preview record', self.check()[1][0])
