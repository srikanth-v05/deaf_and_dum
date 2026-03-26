import setuptools

setuptools.setup(
    name='audio-speech-to-sign-language-converter',
    version='0.1.0',
    description='Flask app for text/speech to sign-language animation',
    author='Jigar Gajjar',
    author_email='jigargajjar.55jg@gmail.com',
    url='https://github.com/jigargajjar55/Audio-Speech-To-Sign-Language-Converter',
    py_modules=['app'],
    install_requires=['Flask', 'nltk'],
)
