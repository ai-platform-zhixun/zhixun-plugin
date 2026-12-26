"""Synthetic tests for hierarchy, identity, and display exceptions."""
import unittest

from org_standard import paths, display


class OrgTest(unittest.TestCase):
    def test_paths_do_not_merge_names_or_flatten_subsidiaries(self):
        parents = {'root':None, 'a':'root', 'b':'a', 'office1':'a', 'office2':'b'}
        self.assertEqual(paths(parents)['office2'], ['root','a','b','office2'])
        self.assertNotEqual(paths(parents)['office1'], paths(parents)['office2'])

    def test_bad_tree(self):
        for bad in ({'a':None, 'b':None}, {'a':None,'b':'c'}, {'a':None,'b':'c','c':'b'}):
            with self.assertRaises(ValueError):
                paths(bad)

    def test_no_blind_renames(self):
        self.assertEqual(display('商品二', '另一单位', '另一单位'), '商品二')
        self.assertEqual(display('综合部（北分）', '飞创公司', '北京分公司'), '综合部')
        self.assertEqual(display('综合部（北分）', '飞创公司', '其他分公司'), '综合部（北分）')
        self.assertEqual(display('虚拟部', '物业公司', '物业公司'), '业务创新部')


if __name__ == '__main__':
    unittest.main()
